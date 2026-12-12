cmake_minimum_required(VERSION 3.20)
project(AlgotradeCompute LANGUAGES CXX)

# Вычислительное ядро используется и сервером, и консольной программой.
add_library(forecast_core STATIC src/forecast.cpp)
target_include_directories(forecast_core PUBLIC "${CMAKE_CURRENT_SOURCE_DIR}/src")
target_compile_features(forecast_core PUBLIC cxx_std_17)

# У консольной программы и gRPC-сервера разные точки входа main().
add_executable(forecast_demo src/main.cpp)
target_link_libraries(forecast_demo PRIVATE forecast_core)

# При необходимости ядро можно собрать без сетевых зависимостей.
option(ALGOTRADE_BUILD_GRPC "Build the forecast gRPC server" ON)

if(ALGOTRADE_BUILD_GRPC)
  # Поддерживаем пакеты Protobuf с конфигурацией CMake и модуль FindProtobuf.
  find_package(Protobuf CONFIG QUIET)
  if(NOT Protobuf_FOUND)
    find_package(Protobuf REQUIRED)
  endif()
  find_package(gRPC CONFIG REQUIRED)

  if(NOT TARGET protobuf::protoc OR NOT TARGET gRPC::grpc_cpp_plugin)
    message(FATAL_ERROR "protoc and grpc_cpp_plugin are required")
  endif()

  set(PROTO_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../proto")
  set(PROTO_FILE "${PROTO_ROOT}/forecast/v1/forecast.proto")
  set(GENERATED_DIR "${CMAKE_CURRENT_BINARY_DIR}/generated")
  set(GENERATED_BASE "${GENERATED_DIR}/forecast/v1/forecast")

  # Генерируем C++ код при сборке, используя установленную версию Protobuf.
  # Файлы из compute/generated не изменяем и не включаем в сборку.
  add_custom_command(
    OUTPUT
      "${GENERATED_BASE}.pb.cc"
      "${GENERATED_BASE}.pb.h"
      "${GENERATED_BASE}.grpc.pb.cc"
      "${GENERATED_BASE}.grpc.pb.h"
    COMMAND ${CMAKE_COMMAND} -E make_directory "${GENERATED_DIR}"
    COMMAND $<TARGET_FILE:protobuf::protoc>
      "--proto_path=${PROTO_ROOT}"
      "--cpp_out=${GENERATED_DIR}"
      "--grpc_out=${GENERATED_DIR}"
      "--plugin=protoc-gen-grpc=$<TARGET_FILE:gRPC::grpc_cpp_plugin>"
      "${PROTO_FILE}"
    DEPENDS "${PROTO_FILE}" protobuf::protoc gRPC::grpc_cpp_plugin
    VERBATIM
  )

  add_library(forecast_proto STATIC
    "${GENERATED_BASE}.pb.cc"
    "${GENERATED_BASE}.pb.h"
    "${GENERATED_BASE}.grpc.pb.cc"
    "${GENERATED_BASE}.grpc.pb.h"
  )
  target_include_directories(forecast_proto PUBLIC "${GENERATED_DIR}")
  target_link_libraries(forecast_proto PUBLIC protobuf::libprotobuf gRPC::grpc++)
  target_compile_features(forecast_proto PUBLIC cxx_std_17)

  add_executable(grpc_server src/grpc_server.cpp)
  add_dependencies(grpc_server forecast_proto)
  target_link_libraries(grpc_server PRIVATE forecast_core forecast_proto)
endif()
