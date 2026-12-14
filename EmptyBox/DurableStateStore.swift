import Foundation
import CryptoKit

/// Canonical state lives outside WebKit quota and cache lifecycle, with verified recovery copies.
final class DurableStateStore {
    struct Snapshot { let value:String?; let revision:String; let recovered:Bool }
    private struct Record:Codable { let version:Int; let revision:String; let value:String; let checksum:String }
    private let root:URL
    private let fm:FileManager
    static let shared = DurableStateStore()
    init(directory:URL? = nil, fileManager:FileManager = .default) {
        fm=fileManager
        root=directory ?? fileManager.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("EmptyBoxState",isDirectory:true)
    }
    private var current:URL { root.appendingPathComponent("daily-v3.json") }
    private var previous:URL { root.appendingPathComponent("daily-v3.previous.json") }
    private var original:URL { root.appendingPathComponent("daily-v3.migration.json") }
    private func checksum(_ value:String)->String { SHA256.hash(data:Data(value.utf8)).map{String(format:"%02x",$0)}.joined() }
    private func failure(_ message:String)->NSError { NSError(domain:"EmptyBoxState",code:1,userInfo:[NSLocalizedDescriptionKey:message]) }
    private func validate(_ value:String)throws {
        let data=Data(value.utf8)
        guard (try JSONSerialization.jsonObject(with:data)) is [String:Any] else { throw failure("存档格式损坏，原文件已保留，未覆盖。") }
    }
    private func decode(_ url:URL)throws->Record {
        let record=try JSONDecoder().decode(Record.self,from:Data(contentsOf:url))
        guard record.version==1,record.checksum==checksum(record.value) else { throw failure("存档完整性检查失败。") }
        try validate(record.value);return record
    }
    func read()throws->Snapshot {
        if fm.fileExists(atPath:current.path),let record=try? decode(current) { return Snapshot(value:record.value,revision:record.revision,recovered:false) }
        for url in [previous,original] where fm.fileExists(atPath:url.path) {
            if let record=try? decode(url) { return Snapshot(value:record.value,revision:record.revision,recovered:true) }
        }
        if [current,previous,original].contains(where:{fm.fileExists(atPath:$0.path)}) { throw failure("存档读取失败，已保留原文件并停止覆盖，请重试读取。") }
        return Snapshot(value:nil,revision:"empty",recovered:false)
    }
    private func atomic(_ data:Data,to url:URL)throws {
        try data.write(to:url,options:[.atomic,.completeFileProtectionUntilFirstUserAuthentication])
    }
    func write(_ value:String,expectedRevision:String)throws->Snapshot {
        try validate(value)
        let old=try read()
        guard old.revision==expectedRevision else { throw failure("另一个页面已更新存档，本页旧快照未覆盖新记录，请返回主页重新进入。") }
        if old.value==value && !old.recovered { return old }
        try fm.createDirectory(at:root,withIntermediateDirectories:true)
        let record=Record(version:1,revision:UUID().uuidString,value:value,checksum:checksum(value))
        let bytes=try JSONEncoder().encode(record)
        if let oldValue=old.value {
            // Never copy a corrupt primary over its verified backup.
            let backup=Record(version:1,revision:old.revision,value:oldValue,checksum:checksum(oldValue))
            try atomic(JSONEncoder().encode(backup),to:previous)
        } else if !fm.fileExists(atPath:original.path) { try atomic(bytes,to:original) }
        try atomic(bytes,to:current)
        return Snapshot(value:value,revision:record.revision,recovered:false)
    }
}
