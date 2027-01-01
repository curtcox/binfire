import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// lib/core and lib/transfer hold the app's logic, so they may import only what is listed here:
/// never Flutter, a plugin, dart:io, dart:ui or lib/ui. Core may not import transfer.
const _dart = {'async', 'collection', 'convert', 'math', 'typed_data'};
const _packages = {'crypto', 'http', 'qr'};
const _siblings = {
  'core': <String>{},
  'transfer': {'core'},
};

final _directive = RegExp(r'^\s*(?:import|export|part)\s[^;]*;', multiLine: true);
final _quoted = RegExp('''["']([^"']+)["']''');

Iterable<String> forbiddenImports(String folder, String source) => _directive
    .allMatches(source)
    .expand((d) => _quoted.allMatches(d[0]!))
    .map((q) => q[1]!)
    .where((uri) => !_allowed(folder, uri));

bool _allowed(String folder, String uri) {
  if (uri.startsWith('dart:')) return _dart.contains(uri.substring(5));
  if (uri.startsWith('package:')) return _packages.contains(uri.substring(8).split('/').first);
  final parts = uri.split('/');
  if (parts.length == 1) return true;
  return parts.length == 3 && parts[0] == '..' && _siblings[folder]!.contains(parts[1]);
}

void main() {
  for (final folder in _siblings.keys) {
    test('lib/$folder has no UI or platform imports', () {
      final files = Directory('lib/$folder').listSync(recursive: true).whereType<File>();
      expect(files, isNotEmpty);
      for (final file in files) {
        expect(forbiddenImports(folder, file.readAsStringSync()), isEmpty, reason: file.path);
      }
    });
  }

  test('the check notices what it forbids', () {
    for (final uri in ['dart:io', 'dart:ui', 'package:flutter/material.dart', '../ui/ids.dart', '../transfer/scan.dart']) {
      expect(forbiddenImports('core', "import 'dart:convert';\nimport '$uri'\n    show a;\n"), [uri]);
    }
    expect(forbiddenImports('core', "import 'url.dart' if (dart.library.ui) 'dart:ui';"), ['dart:ui']);
    expect(forbiddenImports('transfer', "import '../core/cid.dart';\nexport 'package:qr/qr.dart';"), isEmpty);
  });
}
