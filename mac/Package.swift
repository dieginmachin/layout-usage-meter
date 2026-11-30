// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "LayoutUsageMeter",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(name: "LayoutUsageMeter", path: "Sources/LayoutUsageMeter")
    ]
)
