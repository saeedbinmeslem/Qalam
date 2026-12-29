#include "docker_sandbox.hpp"

#include <algorithm>
#include <chrono>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <random>
#include <sstream>

#ifndef _WIN32
#include <sys/wait.h>
#endif

namespace fs = std::filesystem;

namespace qalam::evaluator::adapters {
namespace {

std::string shell_quote(const std::string& value) {
  std::string out = "'";
  for (char c : value) {
    if (c == '\'') out += "'\\''";
    else out.push_back(c);
  }
  out.push_back('\'');
  return out;
}

std::string work_volume_name() {
  const char* v = std::getenv("EVALUATOR_WORK_VOLUME");
  return (v && *v) ? std::string(v) : std::string();
}

std::string mount_flag(const std::string& workspace_dir, bool read_only) {
  const std::string vol = work_volume_name();
  if (!vol.empty()) {
    const std::string subdir = fs::path(workspace_dir).filename().string();
    std::ostringstream out;
    out << "--mount " << shell_quote("type=volume,src=" + vol + ",dst=/work,volume-subpath=" + subdir + (read_only ? ",readonly" : ""));
    return out.str();
  }
  return "-v " + shell_quote(workspace_dir + (read_only ? ":/work:ro" : ":/work:rw"));
}

std::string make_temp_dir() {
  std::random_device rd;
  std::ostringstream name;
  name << "qalam-eval-" << std::hex << rd() << '-' << rd();
  const char* custom_base = std::getenv("EVALUATOR_WORK_DIR");
  const fs::path base = (custom_base && *custom_base) ? fs::path(custom_base) : fs::path("/var/lib/qalam-eval");
  std::error_code ec;
  fs::create_directories(base, ec);
  // 0711 prevents directory listing across submissions while allowing subpath traversal
  fs::permissions(
      base,
      fs::perms::owner_all | fs::perms::group_exec | fs::perms::others_exec,
      fs::perm_options::replace,
      ec);
  auto dir = base / name.str();
  fs::create_directories(dir);
  return dir.string();
}

std::string read_file_capped(const fs::path& path, std::size_t max_bytes) {
  std::ifstream in(path, std::ios::binary);
  if (!in) return "";
  std::string buf(max_bytes, '\0');
  in.read(buf.data(), static_cast<std::streamsize>(max_bytes));
  buf.resize(static_cast<std::size_t>(in.gcount()));
  return buf;
}

int extract_exit_code(int raw_status) {
#ifdef _WIN32
  return raw_status;
#else
  if (raw_status == -1) return -1;
  if (WIFEXITED(raw_status)) return WEXITSTATUS(raw_status);
  if (WIFSIGNALED(raw_status)) return 128 + WTERMSIG(raw_status);
  return raw_status;
#endif
}

} // namespace

DockerSandbox::DockerSandbox(std::string cpp_image, std::string python_image)
    : cpp_image_(std::move(cpp_image)), python_image_(std::move(python_image)) {}

std::string DockerSandbox::prepare_workspace(const domain::Submission& submission) {
  std::string dir = make_temp_dir();
  // Ensure unprivileged compiler user (65534:65534) can write compiled output in compile phase.
  // Runtime phase mounts this directory strictly read-only (:ro).
  std::error_code ec;
  fs::permissions(
      dir,
      fs::perms::owner_all | fs::perms::group_all | fs::perms::others_all,
      fs::perm_options::replace,
      ec);
  const std::string filename = submission.language == domain::Language::Cpp ? "solution.cpp" : "solution.py";
  const auto code_path = fs::path(dir) / filename;
  std::ofstream out(code_path, std::ios::binary);
  out << submission.student_code;
  out.close();
  fs::permissions(
      code_path,
      fs::perms::owner_read | fs::perms::owner_write | fs::perms::group_read | fs::perms::others_read,
      fs::perm_options::replace,
      ec);
  return dir;
}

void DockerSandbox::cleanup_workspace(const std::string& workspace_dir) {
  std::error_code ec;
  fs::remove_all(workspace_dir, ec);
}

domain::CompilationResult DockerSandbox::compile_or_check(
    const domain::Submission& submission,
    const std::string& workspace_dir) {
  domain::CompilationResult result;
  const auto start = std::chrono::steady_clock::now();
  const auto err_file = fs::path(workspace_dir) / "compile.err";
  const std::string image = submission.language == domain::Language::Cpp ? cpp_image_ : python_image_;

  std::ostringstream cmd;
  cmd << "timeout --signal=KILL 45s docker run --rm "
      << "--network=none "
      << "--cap-drop=ALL --security-opt=no-new-privileges "
      << "--user 65534:65534 "
      << "--pids-limit=32 "
      << "--memory=256m --memory-swap=256m --cpus=1 "
      << "--tmpfs /tmp:rw,noexec,nosuid,size=64m "
      << mount_flag(workspace_dir, false) << " -w /work "
      << shell_quote(image) << ' ';

  if (submission.language == domain::Language::Cpp) {
    cmd << "g++ -std=c++20 -O2 -Wall -Wextra solution.cpp -o solution";
  } else {
    cmd << "env PYTHONPYCACHEPREFIX=/tmp/pycache python3 -m py_compile solution.py";
  }
  cmd << " > /dev/null 2> " << shell_quote(err_file.string());

  const int raw = std::system(cmd.str().c_str());
  const int code = extract_exit_code(raw);
  const auto end = std::chrono::steady_clock::now();

  result.compilation_time_ms = static_cast<int>(
      std::chrono::duration_cast<std::chrono::milliseconds>(end - start).count());
  result.success = (code == 0);
  result.compiler_output = read_file_capped(err_file, 16384);
  return result;
}

ports::SandboxRunResult DockerSandbox::run_test(const ports::SandboxRunRequest& request) {
  ports::SandboxRunResult result;
  const fs::path ws(request.working_dir);
  const fs::path in_file = ws / "stdin.txt";
  const fs::path out_file = ws / "stdout.txt";
  const fs::path err_file = ws / "stderr.txt";

  {
    std::ofstream in(in_file, std::ios::binary);
    in << request.stdin_data;
  }

  const int mem_mb = request.limits.max_memory_mb > 0 ? request.limits.max_memory_mb : 128;
  const int wall_s = std::max(1, (request.limits.max_wall_time_ms + 999) / 1000);
  // Allow Docker container startup overhead outside while enforcing exact student wall_s inside.
  // PID limit = 2: PID 1 is `timeout`, PID 2 is the student process -> 0 extra forks allowed (blocks fork bombs).
  const int outer_s = wall_s + 20;
  const std::string image = request.language == domain::Language::Cpp ? cpp_image_ : python_image_;

  std::ostringstream cmd;
  cmd << "timeout --signal=KILL " << outer_s << "s docker run --rm -i "
      << "--network=none "
      << "--read-only "
      << "--cap-drop=ALL --security-opt=no-new-privileges "
      << "--user 65534:65534 "
      << "--pids-limit=2 "
      << "--memory=" << mem_mb << "m --memory-swap=" << mem_mb << "m --cpus=1 "
      << "--tmpfs /tmp:rw,noexec,nosuid,size=32m "
      << mount_flag(request.working_dir, true) << " -w /work "
      << shell_quote(image) << ' '
      << "timeout --signal=KILL " << wall_s << "s ";

  if (request.language == domain::Language::Cpp) {
    cmd << "./solution";
  } else {
    cmd << "env PYTHONDONTWRITEBYTECODE=1 python3 -I solution.py";
  }
  cmd << " < " << shell_quote(in_file.string())
      << " > " << shell_quote(out_file.string())
      << " 2> " << shell_quote(err_file.string());

  const auto start = std::chrono::steady_clock::now();
  const int raw = std::system(cmd.str().c_str());
  const int code = extract_exit_code(raw);
  const auto end = std::chrono::steady_clock::now();

  result.cpu_time_ms = static_cast<int>(
      std::chrono::duration_cast<std::chrono::milliseconds>(end - start).count());
  result.exit_code = code;
  // GNU timeout returns 124 (SIGTERM) or 137 (SIGKILL); Docker OOM kill also returns 137
  if (code == 124 || (code == 137 && result.cpu_time_ms >= wall_s * 900)) {
    result.timed_out = true;
  } else if (code == 137) {
    result.memory_exceeded = true;
  }

  const std::size_t cap = request.limits.max_output_bytes > 0 ? request.limits.max_output_bytes : 65536;
  result.stdout_data = read_file_capped(out_file, cap);
  result.stderr_data = read_file_capped(err_file, 16384);
  return result;
}

} // namespace qalam::evaluator::adapters
