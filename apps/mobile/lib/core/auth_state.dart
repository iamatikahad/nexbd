import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'api_client.dart';

class AuthState extends ChangeNotifier {
  final SharedPreferences prefs;
  final ApiClient api;

  AuthState({required this.prefs, required this.api});

  bool _loading = true;
  bool _authenticated = false;
  Map<String, dynamic>? user;

  bool get isLoading => _loading;
  bool get isAuthenticated => _authenticated;
  Map<String, dynamic>? get currentUser => user;

  Future<void> init() async {
    _authenticated = api.accessToken != null;
    if (_authenticated) {
      try {
        user = await api.get('/users/me') as Map<String, dynamic>;
      } catch (_) {
        _authenticated = false;
      }
    }
    _loading = false;
    notifyListeners();
  }

  Future<void> login(String identifier, String password) async {
    final data = await api.post('/auth/login', {
      'identifier': identifier,
      'password': password,
    }) as Map<String, dynamic>;
    await api.saveTokens(data);
    user = await api.get('/users/me') as Map<String, dynamic>;
    _authenticated = true;
    notifyListeners();
  }

  Future<void> registerPhone(String phone, String? password, String? displayName) async {
    final res = await api.post('/auth/register/phone', {
      'phone': phone,
      'password': password,
      'displayName': displayName,
    }) as Map<String, dynamic>;
    // OTP verification returns tokens
    final verify = await api.post('/auth/verify-otp', {
      'phone': res['phone'],
      'otp': res['devOtp'], // dev mode only — real SMS flow enters OTP manually
    }) as Map<String, dynamic>;
    await api.saveTokens(verify);
    user = await api.get('/users/me') as Map<String, dynamic>;
    _authenticated = true;
    notifyListeners();
  }

  Future<void> verifyOtp(String phone, String otp) async {
    final data = await api.post('/auth/verify-otp', {'phone': phone, 'otp': otp})
        as Map<String, dynamic>;
    await api.saveTokens(data);
    user = await api.get('/users/me') as Map<String, dynamic>;
    _authenticated = true;
    notifyListeners();
  }

  Future<void> logout() async {
    final rt = api.refreshToken;
    if (rt != null) {
      try {
        await api.post('/auth/logout', {'refreshToken': rt});
      } catch (_) {}
    }
    await api.logout();
    user = null;
    _authenticated = false;
    notifyListeners();
  }
}
