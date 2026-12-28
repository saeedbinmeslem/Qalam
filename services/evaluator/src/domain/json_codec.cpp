#include "json_codec.hpp"

#include <cctype>
#include <map>
#include <sstream>
#include <stdexcept>
#include <variant>

namespace qalam::evaluator::domain {
namespace {

struct JsonValue {
  using Object = std::map<std::string, JsonValue>;
  using Array = std::vector<JsonValue>;
  std::variant<std::nullptr_t, bool, double, std::string, Array, Object> data = nullptr;

  bool is_object() const { return std::holds_alternative<Object>(data); }
  bool is_array() const { return std::holds_alternative<Array>(data); }
  bool is_string() const { return std::holds_alternative<std::string>(data); }
  bool is_bool() const { return std::holds_alternative<bool>(data); }
  bool is_number() const { return std::holds_alternative<double>(data); }

  const Object& as_object() const { return std::get<Object>(data); }
  const Array& as_array() const { return std::get<Array>(data); }
  const std::string& as_string() const { return std::get<std::string>(data); }
  bool as_bool() const { return std::get<bool>(data); }
  double as_number() const { return std::get<double>(data); }
};

class Parser {
 public:
  explicit Parser(const std::string& s) : s_(s) {}

  JsonValue parse() {
    skip_ws();
    auto v = parse_value();
    skip_ws();
    if (pos_ != s_.size()) throw std::runtime_error("Trailing characters in JSON");
    return v;
  }

 private:
  const std::string& s_;
  std::size_t pos_ = 0;

  void skip_ws() {
    while (pos_ < s_.size() && std::isspace(static_cast<unsigned char>(s_[pos_]))) ++pos_;
  }

  char peek() const {
    if (pos_ >= s_.size()) throw std::runtime_error("Unexpected end of JSON");
    return s_[pos_];
  }

  char get() {
    char c = peek();
    ++pos_;
    return c;
  }

  void expect_literal(const char* lit) {
    for (const char* p = lit; *p; ++p) {
      if (get() != *p) throw std::runtime_error("Invalid JSON literal");
    }
  }

  std::string parse_string() {
    if (get() != '"') throw std::runtime_error("Expected '\"'");
    std::string out;
    while (true) {
      char c = get();
      if (c == '"') break;
      if (c == '\\') {
        char e = get();
        switch (e) {
          case '"': out.push_back('"'); break;
          case '\\': out.push_back('\\'); break;
          case '/': out.push_back('/'); break;
          case 'b': out.push_back('\b'); break;
          case 'f': out.push_back('\f'); break;
          case 'n': out.push_back('\n'); break;
          case 'r': out.push_back('\r'); break;
          case 't': out.push_back('\t'); break;
          case 'u': {
            if (pos_ + 4 > s_.size()) throw std::runtime_error("Invalid unicode escape");
            unsigned int code = 0;
            for (int i = 0; i < 4; ++i) {
              char h = get();
              code <<= 4;
              if (h >= '0' && h <= '9') code |= static_cast<unsigned int>(h - '0');
              else if (h >= 'a' && h <= 'f') code |= static_cast<unsigned int>(10 + h - 'a');
              else if (h >= 'A' && h <= 'F') code |= static_cast<unsigned int>(10 + h - 'A');
              else throw std::runtime_error("Invalid hex digit");
            }
            if (code < 0x80) {
              out.push_back(static_cast<char>(code));
            } else if (code < 0x800) {
              out.push_back(static_cast<char>(0xC0 | (code >> 6)));
              out.push_back(static_cast<char>(0x80 | (code & 0x3F)));
            } else {
              out.push_back(static_cast<char>(0xE0 | (code >> 12)));
              out.push_back(static_cast<char>(0x80 | ((code >> 6) & 0x3F)));
              out.push_back(static_cast<char>(0x80 | (code & 0x3F)));
            }
            break;
          }
          default: throw std::runtime_error("Unknown escape sequence");
        }
      } else {
        out.push_back(c);
      }
    }
    return out;
  }

  JsonValue parse_number() {
    std::size_t start = pos_;
    if (s_[pos_] == '-') ++pos_;
    while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
    if (pos_ < s_.size() && s_[pos_] == '.') {
      ++pos_;
      while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
    }
    if (pos_ < s_.size() && (s_[pos_] == 'e' || s_[pos_] == 'E')) {
      ++pos_;
      if (pos_ < s_.size() && (s_[pos_] == '+' || s_[pos_] == '-')) ++pos_;
      while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
    }
    return JsonValue{std::stod(s_.substr(start, pos_ - start))};
  }

  JsonValue parse_value() {
    skip_ws();
    char c = peek();
    if (c == '"') return JsonValue{parse_string()};
    if (c == '{') {
      get();
      JsonValue::Object obj;
      skip_ws();
      if (peek() == '}') {
        get();
        return JsonValue{std::move(obj)};
      }
      while (true) {
        skip_ws();
        std::string key = parse_string();
        skip_ws();
        if (get() != ':') throw std::runtime_error("Expected ':'");
        obj[std::move(key)] = parse_value();
        skip_ws();
        char sep = get();
        if (sep == '}') break;
        if (sep != ',') throw std::runtime_error("Expected ',' or '}'");
      }
      return JsonValue{std::move(obj)};
    }
    if (c == '[') {
      get();
      JsonValue::Array arr;
      skip_ws();
      if (peek() == ']') {
        get();
        return JsonValue{std::move(arr)};
      }
      while (true) {
        arr.push_back(parse_value());
        skip_ws();
        char sep = get();
        if (sep == ']') break;
        if (sep != ',') throw std::runtime_error("Expected ',' or ']'");
      }
      return JsonValue{std::move(arr)};
    }
    if (c == 't') {
      expect_literal("true");
      return JsonValue{true};
    }
    if (c == 'f') {
      expect_literal("false");
      return JsonValue{false};
    }
    if (c == 'n') {
      expect_literal("null");
      return JsonValue{nullptr};
    }
    if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) return parse_number();
    throw std::runtime_error("Invalid JSON value");
  }
};

std::string json_escape(const std::string& s) {
  std::ostringstream out;
  out << '"';
  for (unsigned char c : s) {
    switch (c) {
      case '"': out << "\\\""; break;
      case '\\': out << "\\\\"; break;
      case '\b': out << "\\b"; break;
      case '\f': out << "\\f"; break;
      case '\n': out << "\\n"; break;
      case '\r': out << "\\r"; break;
      case '\t': out << "\\t"; break;
      default:
        if (c < 0x20) {
          out << "\\u00";
          static const char hex[] = "0123456789abcdef";
          out << hex[(c >> 4) & 0xF] << hex[c & 0xF];
        } else {
          out << static_cast<char>(c);
        }
    }
  }
  out << '"';
  return out.str();
}

std::string opt_string(const std::optional<std::string>& v) {
  return v.has_value() ? json_escape(*v) : "null";
}

const JsonValue* find_key(const JsonValue::Object& obj, const std::string& key) {
  auto it = obj.find(key);
  return it == obj.end() ? nullptr : &it->second;
}

} // namespace

Submission parse_submission_json(const std::string& json_text) {
  JsonValue root = Parser(json_text).parse();
  if (!root.is_object()) throw std::runtime_error("Root JSON must be an object");
  const auto& obj = root.as_object();

  Submission sub;
  if (auto v = find_key(obj, "submission_id"); v && v->is_string()) sub.submission_id = v->as_string();
  if (auto v = find_key(obj, "exercise_id"); v && v->is_string()) sub.exercise_id = v->as_string();

  auto lang_v = find_key(obj, "language");
  if (!lang_v || !lang_v->is_string()) throw std::runtime_error("Missing language field");
  auto parsed_lang = parse_language(lang_v->as_string());
  if (!parsed_lang.has_value()) throw std::runtime_error("Unsupported language (allowed: python, cpp)");
  sub.language = *parsed_lang;

  if (auto v = find_key(obj, "language_version"); v && v->is_string()) {
    sub.language_version = v->as_string();
  } else {
    sub.language_version = sub.language == Language::Cpp ? "c++20" : "3.12";
  }

  auto code_v = find_key(obj, "student_code");
  if (!code_v || !code_v->is_string()) throw std::runtime_error("Missing student_code field");
  sub.student_code = code_v->as_string();

  auto tc_v = find_key(obj, "test_cases");
  if (!tc_v || !tc_v->is_array()) throw std::runtime_error("Missing test_cases array");
  for (const auto& item : tc_v->as_array()) {
    if (!item.is_object()) throw std::runtime_error("Each test case must be an object");
    const auto& tc_obj = item.as_object();
    TestCase tc;
    if (auto id = find_key(tc_obj, "id"); id && id->is_string()) tc.id = id->as_string();
    if (auto in = find_key(tc_obj, "input"); in && in->is_string()) tc.input = in->as_string();
    if (auto exp = find_key(tc_obj, "expected_output"); exp && exp->is_string()) tc.expected_output = exp->as_string();
    if (auto hid = find_key(tc_obj, "is_hidden"); hid && hid->is_bool()) tc.is_hidden = hid->as_bool();
    sub.test_cases.push_back(std::move(tc));
  }

  if (auto lim_v = find_key(obj, "limits"); lim_v && lim_v->is_object()) {
    const auto& lim_obj = lim_v->as_object();
    if (auto v = find_key(lim_obj, "max_cpu_time_ms"); v && v->is_number())
      sub.limits.max_cpu_time_ms = static_cast<int>(v->as_number());
    if (auto v = find_key(lim_obj, "max_wall_time_ms"); v && v->is_number())
      sub.limits.max_wall_time_ms = static_cast<int>(v->as_number());
    if (auto v = find_key(lim_obj, "max_memory_mb"); v && v->is_number())
      sub.limits.max_memory_mb = static_cast<int>(v->as_number());
    if (auto v = find_key(lim_obj, "max_output_bytes"); v && v->is_number())
      sub.limits.max_output_bytes = static_cast<std::size_t>(v->as_number());
    if (auto v = find_key(lim_obj, "allow_network"); v && v->is_bool())
      sub.limits.allow_network = v->as_bool();
  }

  return sub;
}

std::string serialize_response_json(const EvaluationResponse& r) {
  std::ostringstream out;
  out << '{'
      << "\"submission_id\":" << json_escape(r.submission_id) << ','
      << "\"verdict\":" << json_escape(to_string(r.verdict)) << ','
      << "\"compilation\":{"
      << "\"success\":" << (r.compilation.success ? "true" : "false") << ','
      << "\"compiler_output\":" << json_escape(r.compilation.compiler_output) << ','
      << "\"compilation_time_ms\":" << r.compilation.compilation_time_ms
      << "},"
      << "\"summary\":{"
      << "\"total_tests\":" << r.summary.total_tests << ','
      << "\"passed_tests\":" << r.summary.passed_tests << ','
      << "\"peak_memory_kb\":" << r.summary.peak_memory_kb << ','
      << "\"total_cpu_time_ms\":" << r.summary.total_cpu_time_ms
      << "},"
      << "\"test_results\":[";
  for (std::size_t i = 0; i < r.test_results.size(); ++i) {
    if (i > 0) out << ',';
    const auto& tr = r.test_results[i];
    out << '{'
        << "\"test_case_id\":" << json_escape(tr.test_case_id) << ','
        << "\"verdict\":" << json_escape(tr.verdict) << ','
        << "\"actual_output\":" << json_escape(tr.actual_output) << ','
        << "\"cpu_time_ms\":" << tr.cpu_time_ms << ','
        << "\"memory_kb\":" << tr.memory_kb << ','
        << "\"diff\":" << opt_string(tr.diff)
        << '}';
  }
  out << "],"
      << "\"diagnostics\":{"
      << "\"detected_error_category\":" << opt_string(r.diagnostics.detected_error_category) << ','
      << "\"hint_arabic\":" << opt_string(r.diagnostics.hint_arabic)
      << "}}";
  return out.str();
}

} // namespace qalam::evaluator::domain
