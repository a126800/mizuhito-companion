import Foundation

enum PersonaExport {
    static func data(from text: String) throws -> Data {
        guard let raw = text.data(using: .utf8), raw.count <= 350_000,
              let json = try JSONSerialization.jsonObject(with: raw) as? [String: Any],
              json["format"] as? String == "emptybox.persona", json["version"] as? Int == 1,
              let persona = json["persona"] as? [String: Any],
              let title = persona["title"] as? String, !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              let content = persona["content"] as? String, !content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              title.count <= 50, content.count <= 20_000,
              let characters = persona["characters"] as? [String], !characters.isEmpty,
              characters.allSatisfy({ ["mizuhito"].contains($0) }) else {
            throw NSError(domain: "PersonaExport", code: 1, userInfo: [NSLocalizedDescriptionKey: "人设文件格式不正确，未导出"])
        }
        var clean: [String: Any] = ["title": title, "content": content, "characters": characters]
        for (key, limit) in [("description", 240), ("author", 40), ("cover", 180_000)] {
            let value = persona[key] as? String ?? ""
            guard value.count <= limit else { throw NSError(domain: "PersonaExport", code: 2, userInfo: [NSLocalizedDescriptionKey: "人设字段过长，未导出"]) }
            if key == "cover", !value.isEmpty {
                guard value.range(of: #"^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$"#, options: .regularExpression) != nil else {
                    throw NSError(domain: "PersonaExport", code: 3, userInfo: [NSLocalizedDescriptionKey: "封面格式不正确，未导出"])
                }
            }
            clean[key] = value
        }
        return try JSONSerialization.data(withJSONObject: ["format": "emptybox.persona", "version": 1, "persona": clean], options: [.prettyPrinted, .sortedKeys])
    }
}
