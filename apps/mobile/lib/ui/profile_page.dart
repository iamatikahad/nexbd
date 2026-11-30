import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/auth_state.dart';

class ProfilePage extends StatelessWidget {
  const ProfilePage({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    final u = auth.currentUser ?? {};
    return Scaffold(
      appBar: AppBar(title: const Text('Profile')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ListTile(
            leading: CircleAvatar(child: Text('${u['display_name'] ?? u['username'] ?? '?'}'[0])),
            title: Text('${u['display_name'] ?? u['username'] ?? ''}'),
            subtitle: Text('@${u['username'] ?? ''}'),
          ),
          const Divider(),
          ListTile(leading: const Icon(Icons.logout), title: const Text('Log out'),
              onTap: () => auth.logout()),
        ],
      ),
    );
  }
}
