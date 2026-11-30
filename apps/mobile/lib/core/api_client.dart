import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// REST client for the NexBD backend.
/// Base URL defaults to local dev; override via --dart-define=API_URL=...
class ApiClient {
  static const String baseUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://localhost:4000/api',
  );

  final SharedPreferences prefs;
  ApiClient({required this.prefs});

  String? get accessToken => prefs.getString('access_token');
  String? get refreshToken => prefs.getString('refresh_token');

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

  Future<dynamic> get(String path) => _send('GET', path);
  Future<dynamic> post(String path, [Object? body]) => _send('POST', path, body);
  Future<dynamic> put(String path, [Object? body]) => _send('PUT', path, body);
  Future<dynamic> delete(String path, [Object? body]) => _send('DELETE', path, body);

  Future<dynamic> _send(String method, String path, [Object? body]) async {
    final uri = Uri.parse('$baseUrl$path');
    http.Response res;
    switch (method) {
      case 'GET':
        res = await http.get(uri, headers: _headers);
      case 'POST':
        res = await http.post(uri, headers: _headers, body: jsonEncode(body));
      case 'PUT':
        res = await http.put(uri, headers: _headers, body: jsonEncode(body));
      case 'DELETE':
        res = await http.delete(uri, headers: _headers, body: body != null ? jsonEncode(body) : null);
      default:
        throw ArgumentError(method);
    }

    if (res.statusCode == 401) {
      final ok = await _refresh();
      if (ok) return _send(method, path, body);
      await logout();
      throw ApiException(401, 'Session expired');
    }

    final json = jsonDecode(res.body);
    if (res.statusCode >= 400) {
      final err = json['error'];
      throw ApiException(res.statusCode, err?['message'] ?? 'Request failed');
    }
    return json['data'] ?? json;
  }

  Future<bool> _refresh() async {
    final rt = refreshToken;
    if (rt == null) return false;
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/auth/refresh'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'refreshToken': rt}),
      );
      if (res.statusCode != 200) return false;
      final data = jsonDecode(res.body)['data'];
      await prefs.setString('access_token', data['accessToken']);
      await prefs.setString('refresh_token', data['refreshToken']);
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> saveTokens(Map<String, dynamic> data) async {
    await prefs.setString('access_token', data['accessToken']);
    await prefs.setString('refresh_token', data['refreshToken']);
  }

  Future<void> logout() async {
    await prefs.remove('access_token');
    await prefs.remove('refresh_token');
  }
}

class ApiException implements Exception {
  final int status;
  final String message;
  ApiException(this.status, this.message);
  @override
  String toString() => 'ApiException($status): $message';
}
