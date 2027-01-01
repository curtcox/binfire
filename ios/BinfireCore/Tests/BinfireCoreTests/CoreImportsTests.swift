import Foundation
import XCTest

/// BinfireCore holds the app's logic. SwiftPM would accept SwiftUI here (the package also builds
/// for macOS), so this test lists what it may import. UI and platform code belongs in App/Sources.
final class CoreImportsTests: XCTestCase {
    private let allowed: Set<String> = ["CryptoKit", "Foundation"]

    private func forbiddenImports(_ source: String) -> [String] {
        let pattern = #/(?:^|;)[ \t]*(?:@\w+(?:\([^)]*\))?\s+)*(?:(?:public|package|internal|fileprivate|private)\s+)?import\s+(?:(?:struct|class|enum|protocol|typealias|func|let|var|actor)\s+)?(\w+)/#
            .anchorsMatchLineEndings()
        return source.matches(of: pattern).map { String($0.1) }.filter { !allowed.contains($0) }
    }

    func testCoreImportsNoUI() throws {
        let sources = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
            .appendingPathComponent("../../Sources/BinfireCore").standardizedFileURL
        let files = FileManager.default.enumerator(at: sources, includingPropertiesForKeys: nil)?
            .compactMap { $0 as? URL }.filter { $0.pathExtension == "swift" } ?? []
        XCTAssertFalse(files.isEmpty)
        for file in files {
            XCTAssertEqual(forbiddenImports(try String(contentsOf: file, encoding: .utf8)), [], file.lastPathComponent)
        }
    }

    func testTheCheckNoticesWhatItForbids() {
        for line in ["import SwiftUI", "  @_exported import UIKit", "public import WebKit", "import struct SwiftUI.Color",
                     "import Foundation; import SwiftUI", "@_spi(Private) import UIKit", "import UIKit.UIView"] {
            XCTAssertEqual(forbiddenImports("import Foundation\n\(line)\nlet x = 1\n").count, 1, line)
        }
        XCTAssertEqual(forbiddenImports("import CryptoKit\n// import SwiftUI\nlet important = 1\n"), [])
    }
}
