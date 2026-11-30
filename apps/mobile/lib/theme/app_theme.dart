import 'package:flutter/material.dart';

class AppTheme {
  static const Color brand = Color(0xFF0E9F6E);
  static const Color brandDark = Color(0xFF0B7A56);
  static const Color brandLight = Color(0xFFE6F7F0);

  static ThemeData get light => ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: brand,
          primary: brand,
          secondary: brandDark,
        ),
        scaffoldBackgroundColor: const Color(0xFFF6FAF8),
        appBarTheme: const AppBarTheme(
          backgroundColor: Colors.white,
          foregroundColor: Color(0xFF10201A),
          elevation: 0,
        ),
      );

  static ThemeData get dark => ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: brand,
          brightness: Brightness.dark,
          primary: brand,
          secondary: brandDark,
        ),
      );
}
