#include "http_server.hpp"

#include <iostream>
#include <sstream>
#include "../domain/json_codec.hpp"

#ifndef _WIN32
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>
#endif

namespace qalam::evaluator::adapters {

HttpServer::HttpServer(int port, std::string auth_token, usecases::RunSubmission& runner)
    : port_(port), auth_token_(std::move(auth_token)), runner_(runner) {}

#ifdef _WIN32
int HttpServer::listen_and_serve() {
  std::cerr << "qalam_evaluator HTTP server targets Linux Docker containers (POSIX sockets).\n";
  return 1;
}
#else
namespace {

std::string build_http_response(int status, const char* reason, const std::string& body) {
  std::ostringstream out;
  out << "HTTP/1.1 " << status << ' ' << reason << "\r\n"
      << "Content-Type: application/json; charset=utf-8\r\n"
      << "Content-Length: " << body.size() << "\r\n"
      << "Connection: close\r\n\r\n"
      << body;
  return out.str();
}

std::string read_http_request(int fd) {
  std::string data;
  char buf[4096];
  std::size_t header_end = std::string::npos;
  std::size_t content_length = 0;

  while (true) {
    ssize_t n = recv(fd, buf, sizeof(buf), 0);
    if (n <= 0) break;
    data.append(buf, static_cast<std::size_t>(n));
    if (header_end == std::string::npos) {
      header_end = data.find("\r\n\r\n");
      if (header_end != std::string::npos) {
        std::string headers = data.substr(0, header_end);
        auto pos = headers.find("Content-Length:");
        if (pos == std::string::npos) pos = headers.find("content-length:");
        if (pos != std::string::npos) {
          content_length = static_cast<std::size_t>(std::stoul(headers.substr(pos + 15)));
        }
      }
    }
    if (header_end != std::string::npos && data.size() >= header_end + 4 + content_length) break;
    if (data.size() > 262144) break;
  }
  return data;
}

bool has_valid_bearer(const std::string& headers, const std::string& expected_token) {
  if (expected_token.empty()) return true;
  const std::string wanted = "Bearer " + expected_token;
  return headers.find("Authorization: " + wanted) != std::string::npos ||
         headers.find("authorization: " + wanted) != std::string::npos;
}

} // namespace

int HttpServer::listen_and_serve() {
  int server_fd = socket(AF_INET, SOCK_STREAM, 0);
  if (server_fd < 0) {
    std::cerr << "Failed to create socket\n";
    return 1;
  }
  int opt = 1;
  setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  addr.sin_addr.s_addr = INADDR_ANY;
  addr.sin_port = htons(static_cast<uint16_t>(port_));

  if (bind(server_fd, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0 ||
      listen(server_fd, 16) < 0) {
    std::cerr << "Failed to bind/listen on port " << port_ << "\n";
    close(server_fd);
    return 1;
  }

  std::cout << "qalam_evaluator listening on :" << port_ << " (python, cpp)\n";
  while (true) {
    int client_fd = accept(server_fd, nullptr, nullptr);
    if (client_fd < 0) continue;

    std::string raw = read_http_request(client_fd);
    std::string resp;
    auto header_end = raw.find("\r\n\r\n");
    if (header_end == std::string::npos) {
      resp = build_http_response(400, "Bad Request", "{\"error\":\"invalid http request\"}");
    } else {
      std::string headers = raw.substr(0, header_end);
      std::string body = raw.substr(header_end + 4);
      if (headers.rfind("GET /health ", 0) == 0) {
        resp = build_http_response(200, "OK", "{\"status\":\"ok\",\"languages\":[\"python\",\"cpp\"]}");
      } else if (headers.rfind("POST /evaluate ", 0) == 0) {
        if (!has_valid_bearer(headers, auth_token_)) {
          resp = build_http_response(401, "Unauthorized", "{\"error\":\"unauthorized\"}");
        } else {
          try {
            auto submission = domain::parse_submission_json(body);
            auto result = runner_.execute(submission);
            resp = build_http_response(200, "OK", domain::serialize_response_json(result));
          } catch (const std::exception& ex) {
            resp = build_http_response(400, "Bad Request", std::string("{\"error\":\"") + ex.what() + "\"}");
          }
        }
      } else {
        resp = build_http_response(404, "Not Found", "{\"error\":\"not found\"}");
      }
    }
    send(client_fd, resp.data(), resp.size(), 0);
    close(client_fd);
  }
}
#endif

} // namespace qalam::evaluator::adapters
