using System.Security.Cryptography;
using System.IO.Compression;
using System.Numerics;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Xml.Linq;
using unp4k.archive.Content;
using unp4k.archive.Models;
using unp4k.archive.Vfs;

namespace StarmapBuild;

sealed class DiskFolder : VfsFolder
{
    private readonly string _path;
    public DiskFolder(string path, DiskFolder? parent) : base(parent) => _path = path;
    public override string Name => Parent is null ? "root" : Path.GetFileName(_path);
    public override IReadOnlyList<VfsFolder> Folders => Directory.EnumerateDirectories(_path)
        .Select(p => (VfsFolder)new DiskFolder(p, this))
        .OrderBy(f => f.Name, StringComparer.OrdinalIgnoreCase).ToArray();
    public override IReadOnlyList<VfsFile> Files => Directory.EnumerateFiles(_path)
        .Select(p => (VfsFile)new DiskFile(p, this))
        .OrderBy(f => f.Name, StringComparer.OrdinalIgnoreCase).ToArray();
}

sealed class DiskFile : VfsFile
{
    private readonly string _path;
    public DiskFile(string path, DiskFolder parent) : base(parent) => _path = path;
    public override string Name => Path.GetFileName(_path);
    public override long Size => new FileInfo(_path).Length;
    public override Stream Open() => File.OpenRead(_path);
    public override bool IsContainer => Path.GetExtension(_path).ToLowerInvariant() is ".dcb" or ".socpak" or ".zip";
    protected override VfsFolder Mount(CancellationToken token) => Path.GetExtension(_path).ToLowerInvariant() switch
    {
        ".dcb" => DataForgeFolder.OpenFile(_path),
        ".socpak" or ".zip" => ZipTree.Open(_path).Root(Parent),
        _ => base.Mount(token)
    };
}

sealed class ZipTree
{
    private readonly string _path;
    private readonly List<(string Name, long Length)> _entries = [];
    private ZipTree(string path) => _path = path;
    public static ZipTree Open(string path)
    {
        var tree = new ZipTree(path);
        using var zip = ZipFile.OpenRead(path);
        foreach (var entry in zip.Entries)
        {
            var name = entry.FullName.Replace('\\', '/').TrimStart('/');
            if (name.Length > 0 && !name.EndsWith('/')) tree._entries.Add((name, entry.Length));
        }
        return tree;
    }
    public VfsFolder Root(VfsFolder? parent) => new ZipVfsFolder(this, "", "socpak", parent);
    public IReadOnlyList<VfsFolder> Folders(string prefix, ZipVfsFolder parent) => _entries
        .Where(e => e.Name.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
        .Select(e => e.Name[prefix.Length..]).Where(r => r.Contains('/')).Select(r => r[..r.IndexOf('/')])
        .Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(x => x, StringComparer.OrdinalIgnoreCase)
        .Select(x => (VfsFolder)new ZipVfsFolder(this, prefix + x + "/", x, parent)).ToArray();
    public IReadOnlyList<VfsFile> Files(string prefix, ZipVfsFolder parent) => _entries
        .Where(e => e.Name.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) && !e.Name[prefix.Length..].Contains('/'))
        .OrderBy(e => e.Name, StringComparer.OrdinalIgnoreCase)
        .Select(e => (VfsFile)new ZipVfsFile(this, prefix, e.Name, e.Length, parent)).ToArray();
    public byte[] Read(string fullName)
    {
        using var zip = ZipFile.OpenRead(_path);
        var entry = zip.GetEntry(fullName) ?? throw new FileNotFoundException(fullName);
        using var source = entry.Open();
        using var target = new MemoryStream();
        source.CopyTo(target);
        return target.ToArray();
    }
}

sealed class ZipVfsFolder(ZipTree tree, string prefix, string name, VfsFolder? parent) : VfsFolder(parent)
{
    private IReadOnlyList<VfsFolder>? _folders;
    private IReadOnlyList<VfsFile>? _files;
    public override string Name => name;
    public override IReadOnlyList<VfsFolder> Folders => _folders ??= tree.Folders(prefix, this);
    public override IReadOnlyList<VfsFile> Files => _files ??= tree.Files(prefix, this);
}

sealed class ZipVfsFile(ZipTree tree, string prefix, string name, long length, ZipVfsFolder parent) : VfsFile(parent)
{
    public override string Name => Path.GetFileName(name);
    public override long Size => length;
    public override Stream Open() => new MemoryStream(tree.Read(prefix + name[prefix.Length..]));
}

sealed record ExportRecord(string SourcePath, string OutputPath, long Bytes, string Sha256,
    int Files, int Textures, IReadOnlyList<string> Warnings);

sealed record PlacementRecord(string Path, string? Material, string? Palette, string Source, string Container, float[] Transform);

internal static class Program
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    private static async Task<int> Main(string[] args)
    {
        Console.OutputEncoding = new System.Text.UTF8Encoding(false);
        if (args.Length >= 1 && args[0].Equals("read-root", StringComparison.OrdinalIgnoreCase))
            return await ReadRoot(args);
        if (args.Length >= 1 && args[0].Equals("export-list", StringComparison.OrdinalIgnoreCase))
            return await ExportList(args);
        if (args.Length >= 1 && args[0].Equals("export-starmap-surfaces", StringComparison.OrdinalIgnoreCase))
            return await ExportStarMapSurfaces(args);
        if (args.Length < 4 || !args[0].Equals("export-model", StringComparison.OrdinalIgnoreCase))
        {
            Console.Error.WriteLine("usage:");
            Console.Error.WriteLine("  StarmapBuild export-model <extracted-root> <model-path-relative-to-Data> <output.glb> [texture-size]");
            Console.Error.WriteLine("  StarmapBuild export-list <extracted-root> <verified-assets.json> <output-directory> [texture-size]");
            Console.Error.WriteLine("  StarmapBuild export-starmap-surfaces <extracted-root> <verified-assets.json> <output-directory> [max-dimension]");
            Console.Error.WriteLine("  StarmapBuild read-root <extracted-root> <audit-index.json> <scene-root-id> <out.json>");
            return 2;
        }

        var extractedRoot = Path.GetFullPath(args[1]);
        var modelPath = args[2].Replace('\\', '/').TrimStart('/');
        if (modelPath.StartsWith("Data/", StringComparison.OrdinalIgnoreCase)) modelPath = modelPath[5..];
        if (modelPath.Split('/').Any(p => p is ".." or ".")) throw new ArgumentException("Model path must stay inside Data.");
        var outputPath = Path.GetFullPath(args[3]);
        var allowedOutputRoot = Path.GetFullPath(Path.Combine(Environment.CurrentDirectory, "星图重建", "构建-v2")) + Path.DirectorySeparatorChar;
        if (!outputPath.StartsWith(allowedOutputRoot, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Generated model output must stay inside 星图重建/构建-v2.");
        var textureSize = args.Length > 4 && int.TryParse(args[4], out var requested) ? requested : 512;
        if (textureSize is < 64 or > 2048) throw new ArgumentOutOfRangeException(nameof(textureSize), "Texture size must be from 64 to 2048 pixels.");

        var root = new DiskFolder(extractedRoot, null);
        var file = await root.ResolveAsync("Data/" + modelPath) as VfsFile;
        if (file is null) throw new FileNotFoundException("Model path from the verified placement was not present in the extracted Data tree.", modelPath);

        Directory.CreateDirectory(Path.GetDirectoryName(outputPath)!);
        var warnings = new List<string>();
        var result = ModelExport.WriteGltf(file, outputPath, textureSize: textureSize,
            includeLoadout: false, includeInteriors: false, includeLights: false,
            includeSounds: false, mergeMeshes: true);
        warnings.AddRange(result.Warnings);
        var bytes = new FileInfo(outputPath).Length;
        var hash = Convert.ToHexString(SHA256.HashData(await File.ReadAllBytesAsync(outputPath))).ToLowerInvariant();
        var record = new ExportRecord(modelPath, Path.GetRelativePath(Environment.CurrentDirectory, outputPath).Replace('\\', '/'),
            bytes, hash, result.Files, result.Textures, warnings);
        var metadataPath = Path.ChangeExtension(outputPath, ".asset.json");
        await File.WriteAllTextAsync(metadataPath, JsonSerializer.Serialize(record, JsonOptions), new System.Text.UTF8Encoding(false));
        Console.WriteLine(JsonSerializer.Serialize(record, JsonOptions));
        return 0;
    }

    private static async Task<int> ReadRoot(string[] args)
    {
        if (args.Length != 5) throw new ArgumentException("read-root expects extracted root, audit index, scene-root id and output JSON.");
        var extractedRoot = Path.GetFullPath(args[1]);
        var auditPath = Path.GetFullPath(args[2]);
        var rootId = args[3];
        var outputPath = Path.GetFullPath(args[4]);
        var allowedOutputRoot = Path.GetFullPath(Path.Combine(Environment.CurrentDirectory, "星图重建", "构建-v2")) + Path.DirectorySeparatorChar;
        if (!outputPath.StartsWith(allowedOutputRoot, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Generated placement output must stay inside 星图重建/构建-v2.");

        using var audit = JsonDocument.Parse(await File.ReadAllTextAsync(auditPath));
        var roots = audit.RootElement.GetProperty("sceneRoots").EnumerateArray();
        var root = roots.FirstOrDefault(r => r.GetProperty("rootId").GetString() == rootId);
        if (root.ValueKind == JsonValueKind.Undefined) throw new KeyNotFoundException("Scene root not found: " + rootId);
        if (!root.GetProperty("matchedWorkspace").GetBoolean()) throw new InvalidDataException("Unmatched scene root cannot be exported as a verified scene.");
        var pos = ParseTuple(root.GetProperty("pos").GetString(), 3, "pos");
        var rot = ParseTuple(root.GetProperty("rot").GetString(), 4, "rot");
        var quaternion = ParseManifestQuaternion(rot, "scene root");
        var rootTransform = Matrix4x4.CreateFromQuaternion(quaternion) * Matrix4x4.CreateTranslation(pos[0], pos[1], pos[2]);
        var systemOriginTransform = Matrix4x4.CreateTranslation(pos[0], pos[1], pos[2]);
        var folder = new DiskFolder(extractedRoot, null);
        var warnings = new List<string>();
        var options = new ObjectContainerOptions
        {
            MaxDepth = 8,
            IncludeEntities = true,
            IncludeChildren = true,
            IncludeLayers = false,
            IncludeLights = false
        };
        var placements = new List<PlacedGeometry>();
        var relativeContainer = root.GetProperty("ownContainer").GetString();
        if (!string.IsNullOrWhiteSpace(relativeContainer))
        {
            if (!relativeContainer.StartsWith("Data/", StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Scene root own container is not a Data path.");
            var file = await folder.ResolveAsync(relativeContainer) as VfsFile
                ?? throw new FileNotFoundException("Referenced object container is absent from the extracted Data tree.", relativeContainer);
            placements.AddRange(ObjectContainer.Read(file, rootTransform, options, warnings));
        }
        var directChildSummaries = new List<object>();
        if (root.TryGetProperty("children", out var children) && children.ValueKind == JsonValueKind.Array)
        {
            var childIndex = 0;
            foreach (var child in children.EnumerateArray())
            {
                childIndex++;
                var childPath = child.TryGetProperty("name", out var childName) ? childName.GetString() : null;
                if (string.IsNullOrWhiteSpace(childPath) || !childPath.StartsWith("Data/", StringComparison.OrdinalIgnoreCase))
                {
                    warnings.Add($"manifest child {childIndex}: missing or non-Data container path");
                    continue;
                }
                try
                {
                    var childPos = ParseTuple(child.GetProperty("pos").GetString(), 3, $"child[{childIndex}].pos");
                    var childRot = ParseTuple(child.GetProperty("rot").GetString(), 4, $"child[{childIndex}].rot");
                    var childQuaternion = ParseManifestQuaternion(childRot, $"child[{childIndex}]");
                    var childTransform = Matrix4x4.CreateFromQuaternion(childQuaternion) * Matrix4x4.CreateTranslation(childPos[0], childPos[1], childPos[2]);
                    // Direct system children carry system-frame positions. The star root's
                    // rotation orients the star asset, not the coordinate axes of its system.
                    var combinedTransform = childTransform * systemOriginTransform;
                    var childFile = await folder.ResolveAsync(childPath) as VfsFile;
                    if (childFile is null) throw new FileNotFoundException("Manifest child container is absent from the extracted Data tree.", childPath);
                    var childWarnings = new List<string>();
                    var childPlacements = ObjectContainer.Read(childFile, combinedTransform, options, childWarnings);
                    placements.AddRange(childPlacements);
                    warnings.AddRange(childWarnings.Select(w => $"{childPath}: {w}"));
                    directChildSummaries.Add(new { path = childPath, entityName = child.TryGetProperty("entityName", out var entity) ? entity.GetString() : null, position = childPos, quaternionWxyz = childRot, placementCount = childPlacements.Count, warningCount = childWarnings.Count });
                }
                catch (Exception error)
                {
                    warnings.Add($"{childPath}: {error.GetType().Name}: {error.Message}");
                }
            }
        }
        if (placements.Count == 0)
            throw new InvalidDataException("Scene root yielded no placements from either its own container or direct manifest children.");

        var items = audit.RootElement.GetProperty("items").EnumerateArray()
            .Where(i => i.TryGetProperty("uuid", out var uuid) && string.Equals(uuid.GetString(), root.GetProperty("starMapRecord").GetString(), StringComparison.OrdinalIgnoreCase))
            .Select(i => new
            {
                auditId = i.GetProperty("auditId").GetString(),
                kind = i.GetProperty("kind").GetString(),
                name = i.GetProperty("name").GetString(),
                position = i.TryGetProperty("position", out var p) ? p.Clone() : (JsonElement?)null
            }).ToArray();

        var result = new
        {
            schema = "starmap-rebuild.placement-extract/1",
            generatedAtUtc = DateTime.UtcNow.ToString("O"),
            rootId,
            starMapRecord = root.GetProperty("starMapRecord").GetString(),
            matchedWorkspace = true,
            layer = root.GetProperty("layer").GetString(),
            manifest = root.GetProperty("manifest").GetString(),
            rootContainer = relativeContainer,
            directManifestChildren = directChildSummaries,
            sourceRootTransform = new { position = pos, quaternionWxyz = rot },
            rotationConvention = "SOC manifest quaternion order is scalar-first w,x,y,z; converted to System.Numerics x,y,z,w before composing transforms",
            coordinateFrame = "root asset geometry uses the root position and asset rotation; direct system child positions use the system frame and root translation only, not the star asset rotation; StarMap record coordinates are retained separately",
            starMapRecords = items,
            placementCount = placements.Count,
            warnings,
            placements = placements.Select(p => new PlacementRecord(p.Path, p.Material, p.Palette, p.Source.ToString(), p.Container,
                [p.Transform.M11, p.Transform.M12, p.Transform.M13, p.Transform.M14,
                 p.Transform.M21, p.Transform.M22, p.Transform.M23, p.Transform.M24,
                 p.Transform.M31, p.Transform.M32, p.Transform.M33, p.Transform.M34,
                 p.Transform.M41, p.Transform.M42, p.Transform.M43, p.Transform.M44])).ToArray()
        };
        Directory.CreateDirectory(Path.GetDirectoryName(outputPath)!);
        await File.WriteAllTextAsync(outputPath, JsonSerializer.Serialize(result, JsonOptions), new System.Text.UTF8Encoding(false));
        Console.WriteLine($"root={rootId} placements={placements.Count} warnings={warnings.Count} output={Path.GetRelativePath(Environment.CurrentDirectory, outputPath)}");
        return warnings.Count == 0 ? 0 : 5;
    }

    private static async Task<int> ExportList(string[] args)
    {
        if (args.Length is < 4 or > 5) throw new ArgumentException("export-list expects extracted root, asset list, output directory and optional texture size.");
        var extractedRoot = Path.GetFullPath(args[1]);
        var listPath = Path.GetFullPath(args[2]);
        var outputDirectory = Path.GetFullPath(args[3]);
        var allowedOutputRoot = Path.GetFullPath(Path.Combine(Environment.CurrentDirectory, "星图重建", "构建-v2")) + Path.DirectorySeparatorChar;
        if (!outputDirectory.StartsWith(allowedOutputRoot, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Generated model output must stay inside 星图重建/构建-v2.");
        var textureSize = args.Length > 4 && int.TryParse(args[4], out var requested) ? requested : 256;
        if (textureSize is < 64 or > 2048) throw new ArgumentOutOfRangeException(nameof(textureSize));

        using var list = JsonDocument.Parse(await File.ReadAllTextAsync(listPath));
        var assets = list.RootElement.GetProperty("assets").EnumerateArray().ToArray();
        var root = new DiskFolder(extractedRoot, null);
        Directory.CreateDirectory(outputDirectory);
        var records = new List<ExportRecord>();
        var failures = new List<object>();
        for (var i = 0; i < assets.Length; i++)
        {
            var asset = assets[i];
            var modelPath = asset.GetProperty("sourcePath").GetString()!.Replace('\\', '/').TrimStart('/');
            if (modelPath.StartsWith("Data/", StringComparison.OrdinalIgnoreCase)) modelPath = modelPath[5..];
            var outputName = asset.GetProperty("outputFile").GetString()!;
            if (Path.GetFileName(outputName) != outputName || !outputName.EndsWith(".glb", StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Each outputFile must be a simple .glb file name.");
            try
            {
                var file = await root.ResolveAsync("Data/" + modelPath) as VfsFile
                    ?? throw new FileNotFoundException("Verified source path is absent from Data.", modelPath);
                var outputPath = Path.Combine(outputDirectory, outputName);
                var materialOverride = asset.TryGetProperty("materialOverride", out var materialElement)
                    && materialElement.ValueKind == JsonValueKind.String
                    ? materialElement.GetString() : null;
                var variant = materialOverride is null ? null : new ModelVariant("StarMap", "", null, materialOverride, null);
                var result = ModelExport.WriteGltf(file, outputPath, variant: variant, textureSize: textureSize,
                    includeLoadout: false, includeInteriors: false, includeLights: false,
                    includeSounds: false, mergeMeshes: true);
                var bytes = new FileInfo(outputPath).Length;
                var hash = Convert.ToHexString(SHA256.HashData(await File.ReadAllBytesAsync(outputPath))).ToLowerInvariant();
                var record = new ExportRecord(modelPath, Path.GetRelativePath(Environment.CurrentDirectory, outputPath).Replace('\\', '/'),
                    bytes, hash, result.Files, result.Textures, result.Warnings);
                records.Add(record);
                Console.WriteLine($"exported {i + 1}/{assets.Length} {Path.GetFileName(modelPath)} bytes={bytes} textures={result.Textures} warnings={result.Warnings.Count}");
            }
            catch (Exception ex)
            {
                failures.Add(new { sourcePath = modelPath, outputFile = outputName, error = ex.GetType().Name + ": " + ex.Message });
                Console.WriteLine($"failed {i + 1}/{assets.Length} {Path.GetFileName(modelPath)} {ex.GetType().Name}: {ex.Message}");
            }
        }
        var manifest = new { schema = "starmap-rebuild.asset-export/1", generatedAtUtc = DateTime.UtcNow.ToString("O"), textureSize, exported = records, failures };
        var manifestPath = Path.Combine(outputDirectory, "asset-export-manifest.json");
        await File.WriteAllTextAsync(manifestPath, JsonSerializer.Serialize(manifest, JsonOptions), new System.Text.UTF8Encoding(false));
        Console.WriteLine($"summary exported={records.Count} failed={failures.Count} manifest={Path.GetRelativePath(Environment.CurrentDirectory, manifestPath)}");
        return failures.Count == 0 ? 0 : 6;
    }

    private static async Task<int> ExportStarMapSurfaces(string[] args)
    {
        if (args.Length is < 4 or > 5) throw new ArgumentException("export-starmap-surfaces expects extracted root, verified asset list, output directory and optional max texture dimension.");
        var extractedRoot = Path.GetFullPath(args[1]);
        var listPath = Path.GetFullPath(args[2]);
        var outputDirectory = Path.GetFullPath(args[3]);
        var allowedOutputRoot = Path.GetFullPath(Path.Combine(Environment.CurrentDirectory, "星图重建", "构建-v2")) + Path.DirectorySeparatorChar;
        if (!outputDirectory.StartsWith(allowedOutputRoot, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Generated texture output must stay inside 星图重建/构建-v2.");
        var maxDimension = args.Length > 4 && int.TryParse(args[4], out var requested) ? requested : 512;
        if (maxDimension is < 64 or > 2048) throw new ArgumentOutOfRangeException(nameof(maxDimension));

        using var list = JsonDocument.Parse(await File.ReadAllTextAsync(listPath));
        var materials = list.RootElement.GetProperty("assets").EnumerateArray()
            .Where(a => a.TryGetProperty("materialOverride", out var m) && m.ValueKind == JsonValueKind.String)
            .Select(a => a.GetProperty("materialOverride").GetString()!.Replace('\\', '/').TrimStart('/'))
            .Distinct(StringComparer.OrdinalIgnoreCase).Order(StringComparer.OrdinalIgnoreCase).ToArray();
        var root = new DiskFolder(extractedRoot, null);
        Directory.CreateDirectory(outputDirectory);
        var materialRows = new List<object>();
        var textureByPath = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
        var textureRows = new List<object>();
        var failures = new List<object>();
        foreach (var materialPath in materials)
        {
            try
            {
                if (materialPath.Split('/').Any(p => p is ".." or ".")) throw new InvalidDataException("Material path escaped Data.");
                var mtlFile = await root.ResolveAsync("Data/" + Path.ChangeExtension(materialPath, ".mtl")) as VfsFile
                    ?? throw new FileNotFoundException("UUID-verified star map material was not found.", materialPath);
                var document = XDocument.Parse(ContentInspector.ReadText(mtlFile).Text);
                var texPath = document.Descendants().FirstOrDefault(e => e.Name.LocalName == "Texture"
                    && String.Equals((string?)e.Attribute("Map"), "TexSlot4", StringComparison.OrdinalIgnoreCase))?
                    .Attribute("File")?.Value?.Replace('\\', '/').TrimStart('/');
                if (String.IsNullOrWhiteSpace(texPath) || texPath.StartsWith('$'))
                {
                    materialRows.Add(new { materialPath, texture = (string?)null, status = "no-file-backed-texslot4" });
                    continue;
                }
                if (texPath.Split('/').Any(p => p is ".." or ".")) throw new InvalidDataException("Surface texture path escaped Data.");
                var key = texPath.ToLowerInvariant();
                if (!textureByPath.TryGetValue(key, out var textureRecord))
                {
                    var ddsPath = Path.ChangeExtension(texPath, ".dds");
                    var ddsFile = await root.ResolveAsync("Data/" + ddsPath) as VfsFile
                        ?? throw new FileNotFoundException("TexSlot4 surface texture was not found.", ddsPath);
                    var image = DdsDecoder.Decode(ddsFile, maxDimension);
                    var png = PngWriter.Encode(image.Rgba, image.Width, image.Height, opaque: true);
                    var fileName = Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(key))).ToLowerInvariant()[..24] + ".png";
                    await File.WriteAllBytesAsync(Path.Combine(outputDirectory, fileName), png);
                    textureRecord = new { sourceTexturePath = texPath, file = fileName, width = image.Width, height = image.Height,
                        bytes = png.Length, sha256 = Convert.ToHexString(SHA256.HashData(png)).ToLowerInvariant() };
                    textureByPath.Add(key, textureRecord);
                    textureRows.Add(textureRecord);
                }
                materialRows.Add(new { materialPath, texture = key, status = "exported" });
            }
            catch (Exception ex)
            {
                failures.Add(new { materialPath, error = ex.GetType().Name + ": " + ex.Message });
            }
        }
        var manifest = new { schema = "starmap-rebuild.surface-textures/1", generatedAtUtc = DateTime.UtcNow.ToString("O"), maxDimension,
            materials = materialRows, textures = textureRows, failures };
        var manifestPath = Path.Combine(outputDirectory, "surface-texture-manifest.json");
        await File.WriteAllTextAsync(manifestPath, JsonSerializer.Serialize(manifest, JsonOptions), new System.Text.UTF8Encoding(false));
        Console.WriteLine(JsonSerializer.Serialize(new { materialCount = materials.Length, exportedSurfaceTextures = textureRows.Count,
            textureBytes = textureRows.Sum(t => Convert.ToInt64(t.GetType().GetProperty("bytes")!.GetValue(t)!)), failures = failures.Count,
            manifest = Path.GetRelativePath(Environment.CurrentDirectory, manifestPath) }, JsonOptions));
        return failures.Count == 0 ? 0 : 7;
    }

    private static float[] ParseTuple(string? value, int length, string field)
    {
        var parts = (value ?? "").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length != length) throw new InvalidDataException($"Expected {length} components in manifest {field}.");
        var values = parts.Select(x => float.Parse(x, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
        if (values.Any(v => !float.IsFinite(v))) throw new InvalidDataException($"Manifest {field} contains a non-finite value.");
        return values;
    }

    private static Quaternion ParseManifestQuaternion(float[] wxyz, string field)
    {
        if (wxyz.Length != 4) throw new InvalidDataException($"Manifest {field} quaternion must have four components in w,x,y,z order.");
        var length = MathF.Sqrt(wxyz.Sum(value => value * value));
        if (!float.IsFinite(length) || length < 1e-8f) throw new InvalidDataException($"Manifest {field} quaternion has zero or invalid length.");
        return Quaternion.Normalize(new Quaternion(wxyz[1] / length, wxyz[2] / length, wxyz[3] / length, wxyz[0] / length));
    }
}
