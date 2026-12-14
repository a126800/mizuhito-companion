import UIKit
import PhotosUI
import Photos

/// Scene-only, on-disk images. PHPicker needs no extra photo-library permission.
final class SceneBackgroundStore: NSObject, PHPickerViewControllerDelegate {
    private var completion: ((Result<[String:Any],Error>) -> Void)?
    private static var directory: URL {
        get throws {
            let root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            let url = root.appendingPathComponent("ThreePersonBackgrounds", isDirectory: true)
            try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
            return url
        }
    }
    private static func file(_ id: String, thumbnail: Bool = false) throws -> URL {
        guard UUID(uuidString: id) != nil else { throw failure("自定义背景标识无效") }
        return try directory.appendingPathComponent(id + (thumbnail ? "-thumb.jpg" : ".jpg"))
    }
    static func failure(_ text: String) -> NSError { NSError(domain: "EmptyBox.SceneBackground", code: 1, userInfo: [NSLocalizedDescriptionKey: text]) }
    static func list() throws -> [[String:Any]] {
        let root = try directory
        return try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: [.creationDateKey])
            .filter { $0.pathExtension == "jpg" && !$0.lastPathComponent.contains("-thumb") }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
            .map { url in
                let id = url.deletingPathExtension().lastPathComponent
                let data = try Data(contentsOf: file(id, thumbnail: true))
                return ["id": id, "name": "自定义背景", "thumbnail": "data:image/jpeg;base64," + data.base64EncodedString()]
            }
    }
    static func image(_ id: String) throws -> [String:Any] {
        let data = try Data(contentsOf: file(id))
        guard !data.isEmpty, UIImage(data: data) != nil else { throw failure("背景文件损坏，请重新导入") }
        return ["id": id, "url": "data:image/jpeg;base64," + data.base64EncodedString()]
    }
    static func remove(_ id: String) throws {
        try FileManager.default.removeItem(at: file(id))
        try? FileManager.default.removeItem(at: file(id, thumbnail: true))
    }
    func choose(from controller: UIViewController, completion: @escaping (Result<[String:Any],Error>) -> Void) {
        guard self.completion == nil else { completion(.failure(Self.failure("照片选择器已打开"))); return }
        do { guard try Self.list().count < 12 else { throw Self.failure("最多保留 12 张自定义背景，请先删除一张") } }
        catch { completion(.failure(error)); return }
        self.completion = completion
        var configuration = PHPickerConfiguration(photoLibrary: .shared())
        configuration.filter = .images; configuration.selectionLimit = 1
        let picker = PHPickerViewController(configuration: configuration)
        picker.delegate = self; controller.present(picker, animated: true)
    }
    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let provider = results.first?.itemProvider else { finish(.success(["cancelled": true])); return }
        guard provider.canLoadObject(ofClass: UIImage.self) else { finish(.failure(Self.failure("所选文件不是可读取的图片"))); return }
        provider.loadObject(ofClass: UIImage.self) { object, error in
            if let error = error { self.finish(.failure(error)); return }
            guard let image = object as? UIImage, image.size.width > 0, image.size.height > 0 else { self.finish(.failure(Self.failure("图片读取失败，原背景已保留"))); return }
            do {
                func jpeg(_ maxSide: CGFloat, quality: CGFloat) throws -> Data {
                    let scale = min(1, maxSide / max(image.size.width, image.size.height))
                    let size = CGSize(width: max(1, image.size.width * scale), height: max(1, image.size.height * scale))
                    let format = UIGraphicsImageRendererFormat(); format.scale = 1; format.opaque = true
                    let normalized = UIGraphicsImageRenderer(size: size, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
                    guard let data = normalized.jpegData(compressionQuality: quality) else { throw Self.failure("图片压缩失败，原背景已保留") }; return data
                }
                let id = UUID().uuidString, url = try Self.file(id), thumb = try Self.file(id, thumbnail: true)
                do { try jpeg(1920, quality: 0.85).write(to: url, options: .atomic); try jpeg(320, quality: 0.75).write(to: thumb, options: .atomic) }
                catch { try? FileManager.default.removeItem(at: url); try? FileManager.default.removeItem(at: thumb); throw error }
                self.finish(.success(try Self.image(id)))
            } catch { self.finish(.failure(Self.failure("背景保存失败：" + error.localizedDescription))) }
        }
    }
    private func finish(_ result: Result<[String:Any],Error>) { DispatchQueue.main.async { let callback = self.completion; self.completion = nil; callback?(result) } }
}
