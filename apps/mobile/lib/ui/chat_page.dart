import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/api_client.dart';

/// Conversation list — wired to GET /chat/conversations.
class ChatPage extends StatefulWidget {
  const ChatPage({super.key});

  @override
  State<ChatPage> createState() => _ChatPageState();
}

class _ChatPageState extends State<ChatPage> {
  List<dynamic> _conversations = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final api = ApiClient(prefs: prefs);
      final data = await api.get('/chat/conversations') as List;
      setState(() { _conversations = data; _loading = false; });
    } catch (e) {
      setState(() { _error = e.toString(); _loading = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Chat')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!))
              : _conversations.isEmpty
                  ? const Center(child: Text('No conversations yet'))
                  : ListView.builder(
                      itemCount: _conversations.length,
                      itemBuilder: (context, i) {
                        final c = _conversations[i];
                        return ListTile(
                          leading: CircleAvatar(child: Text('${c['title'] ?? '?'}'[0])),
                          title: Text(c['title'] ?? 'Conversation ${c['id']}'),
                          subtitle: Text(c['last_msg_preview'] ?? ''),
                          trailing: c['unread_count'] > 0
                              ? CircleAvatar(radius: 10, child: Text('${c['unread_count']}'))
                              : null,
                        );
                      },
                    ),
    );
  }
}
