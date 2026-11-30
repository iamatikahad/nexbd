import 'dart:async';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'api_client.dart';

/// Socket.IO client for the NexBD /realtime namespace.
/// Derives the WebSocket URL from the same API_URL dart-define — never hardcodes a host.
class SocketService {
  io.Socket? _socket;
  final Map<String, void Function(dynamic)> _listeners = {};

  static String get realtimeUrl {
    final base = ApiClient.baseUrl; // e.g. https://host:8443/api
    final origin = base.replaceFirst(RegExp(r'/api/?$'), '');
    final ws = origin.startsWith('https')
        ? origin.replaceFirst('https', 'wss')
        : origin.replaceFirst('http', 'ws');
    return '$ws/realtime';
  }

  io.Socket connect(String accessToken) {
    _socket?.dispose();
    _socket = io.io(
      realtimeUrl,
      io.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .setAuth({'token': accessToken})
          .enableReconnection()
          .setReconnectionDelay(1000)
          .setReconnectionDelayMax(10000)
          .build(),
    );
    return _socket!;
  }

  void on(String event, void Function(dynamic) handler) {
    _socket?.on(event, handler);
    _listeners[event] = handler;
  }

  void emit(String event, [dynamic data]) => _socket?.emit(event, data);

  void disconnect() {
    _socket?.dispose();
    _socket = null;
    _listeners.clear();
  }

  bool get isConnected => _socket?.connected ?? false;
}
