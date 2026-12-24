import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';

import 'constants.dart';
import 'controls.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  runApp(const MaterialApp(debugShowCheckedModeBanner: false, home: GamePage()));
}

class GamePage extends StatefulWidget {
  const GamePage({super.key});

  @override
  State<GamePage> createState() => _GamePageState();
}

class _GamePageState extends State<GamePage> {
  late final WebViewController _web;
  bool _fighting = false;
  bool _error = false;

  @override
  void initState() {
    super.initState();
    final params = Platform.isIOS
        ? WebKitWebViewControllerCreationParams(
            allowsInlineMediaPlayback: true,
            mediaTypesRequiringUserAction: const <PlaybackMediaTypes>{},
          )
        : const PlatformWebViewControllerCreationParams();
    _web = WebViewController.fromPlatformCreationParams(
      params,
      onPermissionRequest: (request) async {
        // Sur iOS, le système affiche sa propre demande de micro
        if (Platform.isAndroid && !await Permission.microphone.request().isGranted) {
          await request.deny();
        } else {
          await request.grant();
        }
      },
    )
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.black)
      // Le site reconnaît l'application grâce à ce user-agent
      ..setUserAgent('Mozilla/5.0 (Mobile) IronRingApp')
      ..addJavaScriptChannel('IronRingHost', onMessageReceived: (m) {
        if (mounted) setState(() => _fighting = m.message == 'fight');
      })
      ..setNavigationDelegate(NavigationDelegate(
        onWebResourceError: (e) {
          if (e.isForMainFrame == true && mounted) setState(() => _error = true);
        },
      ));
    final platform = _web.platform;
    if (platform is AndroidWebViewController) {
      platform.setMediaPlaybackRequiresUserGesture(false);
    }
    _web.loadRequest(Uri.parse(kBaseUrl));
  }

  void _send(String call) => _web.runJavaScript('window.ironRing?.$call');

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_fighting,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _send('pause()');
      },
      child: Scaffold(
        backgroundColor: Colors.black,
        body: Stack(
          children: [
            WebViewWidget(controller: _web),
            if (_fighting && !_error) Controls(send: _send),
            if (_error)
              ColoredBox(
                color: Colors.black,
                child: Center(
                  child: FilledButton(
                    onPressed: () {
                      setState(() => _error = false);
                      _web.loadRequest(Uri.parse(kBaseUrl));
                    },
                    child: const Text('Serveur injoignable. Réessayer'),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
