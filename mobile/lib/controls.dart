import 'package:flutter/material.dart';

/// Boutons affichés pendant le combat, placés dans les coins pour laisser
/// le centre libre. Glisser le doigt ailleurs sur l'écran oriente le regard.
class Controls extends StatelessWidget {
  const Controls({super.key, required this.send});

  final void Function(String call) send;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Stack(
        children: [
          Positioned(left: 16, bottom: 16, child: Joystick(send: send)),
          Positioned(
            left: 156,
            bottom: 16,
            child: PadButton('COURIR', size: 56, onDown: () => send('run(true)'), onUp: () => send('run(false)')),
          ),
          Positioned(
            right: 16,
            bottom: 96,
            child: PadButton('CROSS', size: 76, color: Colors.red, onDown: () => send("punch('right')")),
          ),
          Positioned(
            right: 104,
            bottom: 40,
            child: PadButton('JAB', size: 68, color: Colors.orange, onDown: () => send("punch('left')")),
          ),
          Positioned(
            right: 16,
            bottom: 12,
            child: PadButton('GARDE', size: 68, color: Colors.blue, onDown: () => send('guard(true)'), onUp: () => send('guard(false)')),
          ),
          // En haut, sous les boutons vocaux
          Positioned(
            top: 64,
            left: 0,
            right: 0,
            child: Center(child: PadButton('II', size: 36, onDown: () => send('pause()'))),
          ),
        ],
      ),
    );
  }
}

class PadButton extends StatefulWidget {
  const PadButton(this.label, {super.key, required this.size, required this.onDown, this.onUp, this.color = Colors.white});

  final String label;
  final double size;
  final Color color;
  final VoidCallback onDown;
  final VoidCallback? onUp;

  @override
  State<PadButton> createState() => _PadButtonState();
}

class _PadButtonState extends State<PadButton> {
  bool _down = false;

  void _set(bool down) {
    setState(() => _down = down);
    down ? widget.onDown() : widget.onUp?.call();
  }

  @override
  Widget build(BuildContext context) {
    return Listener(
      behavior: HitTestBehavior.opaque,
      onPointerDown: (_) => _set(true),
      onPointerUp: (_) => _set(false),
      onPointerCancel: (_) => _set(false),
      child: Container(
        width: widget.size,
        height: widget.size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: widget.color.withValues(alpha: _down ? 0.55 : 0.22),
          border: Border.all(color: Colors.white38),
        ),
        child: Text(widget.label, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold)),
      ),
    );
  }
}

class Joystick extends StatefulWidget {
  const Joystick({super.key, required this.send});

  final void Function(String call) send;

  @override
  State<Joystick> createState() => _JoystickState();
}

class _JoystickState extends State<Joystick> {
  static const double _size = 124;
  Offset _knob = Offset.zero;
  int? _pointer;

  void _move(PointerEvent e) {
    if (e.pointer != _pointer) return;
    var v = (e.localPosition - const Offset(_size / 2, _size / 2)) / (_size / 2);
    if (v.distance > 1) v = v / v.distance;
    setState(() => _knob = v);
    widget.send('move(${v.dx.toStringAsFixed(2)}, ${(-v.dy).toStringAsFixed(2)})');
  }

  void _release(PointerEvent e) {
    if (e.pointer != _pointer) return;
    _pointer = null;
    setState(() => _knob = Offset.zero);
    widget.send('move(0, 0)');
  }

  @override
  Widget build(BuildContext context) {
    return Listener(
      behavior: HitTestBehavior.opaque,
      onPointerDown: (e) {
        _pointer ??= e.pointer;
        _move(e);
      },
      onPointerMove: _move,
      onPointerUp: _release,
      onPointerCancel: _release,
      child: Container(
        width: _size,
        height: _size,
        decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white10, border: Border.all(color: Colors.white38)),
        child: Align(
          alignment: Alignment(_knob.dx, _knob.dy),
          child: const CircleAvatar(radius: 24, backgroundColor: Colors.white38),
        ),
      ),
    );
  }
}
