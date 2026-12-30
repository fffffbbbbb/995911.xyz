using System.IO.Compression;
using System.Numerics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Xml.Linq;
using unp4k.archive.Models;
using unp4k.archive.Vfs;

namespace StarmapAudit;

/// <summary>One external object-container child placed inside a RastarLocationEntity.</summary>
public sealed class PlacedChild
{
    public string Name { get; set; } = "";
    public string EntityName { get; set; } = "";
    public string Class { get; set; } = "";
    public string ClassGuid { get; set; } = "";
    public string Guid { get; set; } = "";
    public string Pos { get; set; } = "";
    public string Rot { get; set; } = "";
}

/// <summary>Disk-backed VFS root for the extracted Data folder.</summary>
sealed class DiskFolder(string path, DiskFolder? parent) : VfsFolder(parent)
{
    private readonly string _path = path;
    public override string Name => parent is null ? "root" : Path.GetFileName(path);
    public override IReadOnlyList<VfsFolder> Folders => Directory.EnumerateDirectories(_path).Select(p => (VfsFolder)new DiskFolder(p, this)).OrderBy(f => f.Name, StringComparer.OrdinalIgnoreCase).ToArray();
    public override IReadOnlyList<VfsFile> Files => Directory.EnumerateFiles(_path).Select(p => (VfsFile)new DiskFile(p, this)).OrderBy(f => f.Name, StringComparer.OrdinalIgnoreCase).ToArray();
}

sealed class DiskFile(string path, DiskFolder parent) : VfsFile(parent)
{
    private readonly string _path = path;
    public override string Name => Path.GetFileName(path);
    public override long Size => new FileInfo(_path).Length;
    public override Stream Open() => File.OpenRead(_path);
    public override bool IsContainer
    {
        get
        {
            var ext = Path.GetExtension(_path).ToLowerInvariant();
            return ext == ".dcb" || ext == ".socpak" || ext == ".zip";
        }
    }
    protected override VfsFolder Mount(CancellationToken token)
    {
        var ext = Path.GetExtension(_path).ToLowerInvariant();
        if (ext == ".dcb") return DataForgeFolder.OpenFile(_path);
        if (ext == ".socpak" || ext == ".zip") return ZipTree.Open(_path).Root(this.Parent);
        return base.Mount(token);
    }
}

/// <summary>Read-only in-memory index of a .socpak ZIP; entries are read from disk on open.</summary>
sealed class ZipTree
{
    private readonly string _path;
    private readonly Dictionary<string, ZipEntryInfo> _entries = new(StringComparer.OrdinalIgnoreCase);
    private readonly List<ZipEntryInfo> _all = new();
    public sealed record ZipEntryInfo(string FullName, long Length);

    private ZipTree(string path) { _path = path; }

    public static ZipTree Open(string path)
    {
        var tree = new ZipTree(path);
        using var zip = ZipFile.OpenRead(path);
        foreach (var e in zip.Entries)
        {
            var name = e.FullName.Replace('\\', '/').TrimStart('/');
            if (name.Length == 0 || name.EndsWith('/')) continue;
            var info = new ZipEntryInfo(name, e.Length);
            tree._entries[name] = info;
            tree._all.Add(info);
        }
        return tree;
    }

    public VfsFolder Root(VfsFolder? parent) => new ZipVfsFolder(this, "", "socpak", parent);

    public IReadOnlyList<VfsFolder> Folders(string prefix, ZipVfsFolder parent)
    {
        return _all.Where(e => e.FullName.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            .Select(e => e.FullName[prefix.Length..])
            .Where(r => r.Contains('/'))
            .Select(r => r[..r.IndexOf('/')])
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(n => n, StringComparer.OrdinalIgnoreCase)
            .Select(n => (VfsFolder)new ZipVfsFolder(this, prefix + n + "/", n, parent))
            .ToArray();
    }

    public IReadOnlyList<VfsFile> Files(string prefix, ZipVfsFolder parent)
    {
        return _all.Where(e => e.FullName.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            .Where(e => !e.FullName[prefix.Length..].Contains('/'))
            .OrderBy(e => e.FullName, StringComparer.OrdinalIgnoreCase)
            .Select(e => (VfsFile)new ZipVfsFile(this, prefix, e, parent))
            .ToArray();
    }

    public byte[] Read(string fullName)
    {
        using var zip = ZipFile.OpenRead(_path);
        var entry = zip.GetEntry(fullName) ?? throw new FileNotFoundException(fullName);
        using var s = entry.Open();
        using var ms = new MemoryStream();
        s.CopyTo(ms);
        return ms.ToArray();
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

sealed class ZipVfsFile : VfsFile
{
    private readonly ZipTree _tree;
    private readonly ZipTree.ZipEntryInfo _entry;
    public ZipVfsFile(ZipTree tree, string prefix, ZipTree.ZipEntryInfo entry, ZipVfsFolder parent) : base(parent)
    {
        _tree = tree;
        _entry = entry;
    }
    public override string Name => Path.GetFileName(_entry.FullName);
    public override long Size => _entry.Length;
    public override Stream Open() => new MemoryStream(_tree.Read(_entry.FullName));
}

/// <summary>A manifest root entity that declares a StarMap record UUID.</summary>
public sealed class ManifestRoot
{
    public string Socpak { get; set; } = "";
    public string Manifest { get; set; } = "";
    /// <summary>The root's own external container reference, when it directly names one (e.g. mining asteroids).</summary>
    public string Name { get; set; } = "";
    public string External { get; set; } = "";
    public string StarMapRecord { get; set; } = "";
    public string EntityName { get; set; } = "";
    public string Class { get; set; } = "";
    public string ClassGuid { get; set; } = "";
    public string Guid { get; set; } = "";
    public string Pos { get; set; } = "";
    public string Rot { get; set; } = "";
    public int ChildCount { get; set; }
    public List<PlacedChild> Children { get; set; } = new();
}

public sealed class ScanResult
{
    public string ExtractedRoot { get; set; } = "";
    public string ScannedAtUtc { get; set; } = "";
    public int SocpakFiles { get; set; }
    public int ParsedManifests { get; set; }
    public int RootEntities { get; set; }
    public int RootsWithStarMapRecord { get; set; }
    public List<ManifestRoot> Roots { get; set; } = new();
    public List<string> Failures { get; set; } = new();
}

public sealed class ModelUse
{
    public string Path { get; set; } = "";
    public int Placements { get; set; }
    public bool HasMaterialOverride { get; set; }
}

public sealed class ContainerSummary
{
    public string Container { get; set; } = "";
    public bool Exists { get; set; }
    public int PlacementCount { get; set; }
    public int BrushPlacements { get; set; }
    public int EntityPlacements { get; set; }
    public int DistinctModels { get; set; }
    public List<ModelUse> Models { get; set; } = new();
    public List<string> MaterialOverrides { get; set; } = new();
    public int WarningCount { get; set; }
    public List<string> Warnings { get; set; } = new();
    public string? Error { get; set; }
}

public sealed class SummarizeResult
{
    public string ExtractedRoot { get; set; } = "";
    public string GeneratedAtUtc { get; set; } = "";
    public int RequestedContainers { get; set; }
    public int FoundContainers { get; set; }
    public int MissingContainers { get; set; }
    public int TotalPlacements { get; set; }
    public int TotalDistinctModels { get; set; }
    public int TotalWarnings { get; set; }
    public List<ContainerSummary> Summaries { get; set; } = new();
}

internal static class Program
{
    private static readonly JsonSerializerOptions JsonOut = new()
    {
        WriteIndented = false,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };

    private static string Attr(XElement e, string name) => e.Attribute(name)?.Value ?? "";

    private static async Task<int> Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        if (args.Length < 3)
        {
            Console.Error.WriteLine("usage:");
            Console.Error.WriteLine("  StarmapAudit scan <extracted-root> <out-index.json>");
            Console.Error.WriteLine("  StarmapAudit summarize <extracted-root> <manifest-index.json> <out-containers.json>");
            Console.Error.WriteLine("  StarmapAudit one <extracted-root> <relative-container.socpak> [out-summary.json]");
            Console.Error.WriteLine("  StarmapAudit read <extracted-root> <relative-container.socpak> [out.json]");
            return 2;
        }
        try
        {
            return args[0].ToLowerInvariant() switch
            {
                "scan" => await Scan(args[1], args[2]),
                "summarize" => await Summarize(args[1], args[2], args[3]),
                "one" => await ReadSummaryOne(args[1], args[2], args.Length > 3 ? args[3] : null),
                "read" => await ReadOne(args[1], args[2], args.Length > 3 ? args[3] : null),
                _ => throw new ArgumentException("unknown command: " + args[0])
            };
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine("FATAL " + ex);
            return 1;
        }
    }

    private static async Task<int> Scan(string rootArg, string outPath)
    {
        var root = Path.GetFullPath(rootArg);
        var containersDir = Path.Combine(root, "Data", "ObjectContainers");
        if (!Directory.Exists(containersDir)) throw new DirectoryNotFoundException(containersDir);
        var files = Directory.EnumerateFiles(containersDir, "*.socpak", SearchOption.AllDirectories)
            .OrderBy(p => p, StringComparer.OrdinalIgnoreCase).ToList();
        Console.Error.WriteLine($"scan: {files.Count} socpak files under {containersDir}");
        var result = new ScanResult
        {
            ExtractedRoot = root,
            ScannedAtUtc = DateTime.UtcNow.ToString("o"),
            SocpakFiles = files.Count
        };
        var n = 0;
        foreach (var file in files)
        {
            n++;
            var rel = Path.GetRelativePath(root, file).Replace('\\', '/');
            try
            {
                using var zip = ZipFile.OpenRead(file);
                var entry = zip.Entries
                    .Where(e => !e.FullName.Contains('/') && !e.FullName.Contains('\\')
                        && e.FullName.EndsWith(".xml", StringComparison.OrdinalIgnoreCase)
                        && !e.FullName.EndsWith("_editor.xml", StringComparison.OrdinalIgnoreCase))
                    .OrderByDescending(e => e.FullName.Equals(Path.GetFileNameWithoutExtension(file) + ".xml", StringComparison.OrdinalIgnoreCase))
                    .ThenBy(e => e.FullName.Length)
                    .FirstOrDefault();
                if (entry is null) { result.Failures.Add(rel + ": no top-level manifest xml"); continue; }
                XDocument doc;
                using (var s = entry.Open()) doc = XDocument.Load(s);
                var rootEl = doc.Root;
                if (rootEl is null || rootEl.Name.LocalName != "ObjectContainer")
                {
                    result.Failures.Add(rel + ": manifest root is not ObjectContainer");
                    continue;
                }
                result.ParsedManifests++;
                var containerRoots = rootEl.Element("ChildObjectContainers")?.Elements("Child").ToList() ?? new List<XElement>();
                foreach (var c in containerRoots)
                {
                    result.RootEntities++;
                    var star = Attr(c, "starMapRecord");
                    if (star.Length == 0) continue;
                    var children = c.Element("ChildObjectContainers")?.Elements("Child").Select(k => new PlacedChild
                    {
                        Name = Attr(k, "name"),
                        EntityName = Attr(k, "entityName"),
                        Class = Attr(k, "class"),
                        ClassGuid = Attr(k, "classGuid"),
                        Guid = Attr(k, "guid"),
                        Pos = Attr(k, "pos"),
                        Rot = Attr(k, "rot")
                    }).ToList() ?? new List<PlacedChild>();
                    result.Roots.Add(new ManifestRoot
                    {
                        Socpak = rel,
                        Manifest = entry.FullName,
                        Name = Attr(c, "name"),
                        External = Attr(c, "external"),
                        StarMapRecord = star.Trim().ToLowerInvariant(),
                        EntityName = Attr(c, "entityName"),
                        Class = Attr(c, "class"),
                        ClassGuid = Attr(c, "classGuid"),
                        Guid = Attr(c, "guid"),
                        Pos = Attr(c, "pos"),
                        Rot = Attr(c, "rot"),
                        ChildCount = children.Count,
                        Children = children
                    });
                }
            }
            catch (Exception ex)
            {
                result.Failures.Add(rel + ": " + ex.GetType().Name + ": " + ex.Message);
            }
            if (n % 1000 == 0) Console.Error.WriteLine($"  scanned {n}/{files.Count}, roots with starMapRecord={result.Roots.Count}, failures={result.Failures.Count}");
        }
        result.RootsWithStarMapRecord = result.Roots.Count;
        result.Roots = result.Roots.OrderBy(r => r.StarMapRecord, StringComparer.Ordinal).ThenBy(r => r.Socpak, StringComparer.OrdinalIgnoreCase).ToList();
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outPath))!);
        await File.WriteAllTextAsync(outPath, JsonSerializer.Serialize(result, JsonOut), new UTF8Encoding(false));
        Console.Error.WriteLine($"scan done: socpaks={result.SocpakFiles}, parsed={result.ParsedManifests}, roots={result.RootEntities}, withStarMapRecord={result.RootsWithStarMapRecord}, failures={result.Failures.Count}");
        Console.Error.WriteLine("wrote " + outPath);
        return 0;
    }

    private static async Task<int> Summarize(string rootArg, string indexPath, string outPath)
    {
        var root = Path.GetFullPath(rootArg);
        var folder = new DiskFolder(root, null);
        using var doc = JsonDocument.Parse(await File.ReadAllTextAsync(indexPath));
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var r in doc.RootElement.GetProperty("Roots").EnumerateArray())
        {
            var own = r.GetProperty("Name").GetString();
            if (!string.IsNullOrWhiteSpace(own) && own.StartsWith("Data/", StringComparison.OrdinalIgnoreCase)) names.Add(own.Replace('\\', '/'));
            foreach (var c in r.GetProperty("Children").EnumerateArray())
            {
                var name = c.GetProperty("Name").GetString();
                if (!string.IsNullOrWhiteSpace(name) && name.StartsWith("Data/", StringComparison.OrdinalIgnoreCase)) names.Add(name.Replace('\\', '/'));
            }
        }
        var ordered = names.OrderBy(x => x, StringComparer.OrdinalIgnoreCase).ToList();
        Console.Error.WriteLine($"summarize: {ordered.Count} distinct child containers");
        var result = new SummarizeResult
        {
            ExtractedRoot = root,
            GeneratedAtUtc = DateTime.UtcNow.ToString("o"),
            RequestedContainers = ordered.Count
        };
        var done = 0;
        foreach (var name in ordered)
        {
            done++;
            var summary = await ReadSummary(folder, name);
            if (!summary.Exists) result.MissingContainers++;
            else result.FoundContainers++;
            result.TotalPlacements += summary.PlacementCount;
            result.TotalDistinctModels += summary.DistinctModels;
            result.TotalWarnings += summary.WarningCount;
            result.Summaries.Add(summary);
            if (done % 50 == 0 || done == ordered.Count) Console.Error.WriteLine($"  read {done}/{ordered.Count}; placements={result.TotalPlacements}; warnings={result.TotalWarnings}; missing={result.MissingContainers}");
        }
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outPath))!);
        await File.WriteAllTextAsync(outPath, JsonSerializer.Serialize(result, JsonOut), new UTF8Encoding(false));
        Console.Error.WriteLine($"summarize done: found={result.FoundContainers}, missing={result.MissingContainers}, placements={result.TotalPlacements}, warnings={result.TotalWarnings}");
        Console.Error.WriteLine("wrote " + outPath);
        return 0;
    }

    /// <summary>Reads one container and returns an aggregate only: no per-placement transforms are retained.</summary>
    private static async Task<ContainerSummary> ReadSummary(DiskFolder folder, string name)
    {
        var summary = new ContainerSummary { Container = name };
        var warnings = new List<string>();
        try
        {
            var node = await folder.ResolveAsync(name);
            if (node is not VfsFile file)
            {
                summary.Exists = false;
                return summary;
            }
            summary.Exists = true;
            var placed = ObjectContainer.Read(file, Matrix4x4.Identity, new ObjectContainerOptions
            {
                MaxDepth = 8,
                IncludeEntities = true,
                IncludeChildren = true,
                IncludeLayers = false,
                IncludeLights = false
            }, warnings);
            summary.PlacementCount = placed.Count;
            summary.BrushPlacements = placed.Count(p => p.Source == PlacementSource.Brush);
            summary.EntityPlacements = placed.Count(p => p.Source == PlacementSource.Entity);
            var groups = placed.GroupBy(p => p.Path, StringComparer.OrdinalIgnoreCase)
                .Select(g => new ModelUse { Path = g.First().Path, Placements = g.Count(), HasMaterialOverride = g.Any(x => !string.IsNullOrWhiteSpace(x.Material)) })
                .OrderByDescending(m => m.Placements).ThenBy(m => m.Path, StringComparer.OrdinalIgnoreCase).ToList();
            summary.Models = groups;
            summary.DistinctModels = groups.Count;
            summary.MaterialOverrides = placed.Where(p => !string.IsNullOrWhiteSpace(p.Material))
                .Select(p => p.Material!).Distinct(StringComparer.OrdinalIgnoreCase)
                .OrderBy(m => m, StringComparer.OrdinalIgnoreCase).ToList();
        }
        catch (Exception ex)
        {
            summary.Error = ex.GetType().Name + ": " + ex.Message;
        }
        summary.WarningCount = warnings.Count;
        summary.Warnings = warnings.Take(30).ToList();
        return summary;
    }

    private static async Task<int> ReadSummaryOne(string rootArg, string container, string? outPath)
    {
        var root = Path.GetFullPath(rootArg);
        var folder = new DiskFolder(root, null);
        var summary = await ReadSummary(folder, container.Replace('\\', '/'));
        var json = JsonSerializer.Serialize(summary, JsonOut);
        if (outPath is not null)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outPath))!);
            await File.WriteAllTextAsync(outPath, json, new UTF8Encoding(false));
        }
        else
        {
            Console.WriteLine(json);
        }
        if (!summary.Exists) return 3;
        if (summary.Error is not null) return 4;
        return 0;
    }

    private static async Task<int> ReadOne(string rootArg, string container, string? outPath)
    {
        var root = Path.GetFullPath(rootArg);
        var folder = new DiskFolder(root, null);
        var node = await folder.ResolveAsync(container.Replace('\\', '/'));
        if (node is not VfsFile file)
        {
            Console.Error.WriteLine("MISSING " + container);
            return 3;
        }
        var warnings = new List<string>();
        var placed = ObjectContainer.Read(file, Matrix4x4.Identity, new ObjectContainerOptions
        {
            MaxDepth = 8,
            IncludeEntities = true,
            IncludeChildren = true,
            IncludeLayers = false,
            IncludeLights = false
        }, warnings);
        Console.WriteLine($"CONTAINER\t{container}\tplacements={placed.Count}\twarnings={warnings.Count}");
        var groups = placed.GroupBy(p => p.Path, StringComparer.OrdinalIgnoreCase).OrderByDescending(g => g.Count()).ToList();
        Console.WriteLine($"DISTINCT_MODELS\t{groups.Count}");
        foreach (var g in groups.Take(60))
        {
            var sample = g.First();
            Console.WriteLine($"  {g.Count(),3} x {sample.Path}\t[{sample.Source}]\tmaterial={sample.Material ?? ""}\tcontainer={sample.Container}");
        }
        foreach (var w in warnings.Take(20)) Console.WriteLine("WARN\t" + w);
        if (outPath is not null)
        {
            var payload = new
            {
                container,
                placementCount = placed.Count,
                warnings,
                placements = placed.Select(p => new
                {
                    path = p.Path,
                    material = p.Material,
                    palette = p.Palette,
                    source = p.Source.ToString(),
                    container = p.Container,
                    transform = new[] { p.Transform.M11, p.Transform.M12, p.Transform.M13, p.Transform.M14, p.Transform.M21, p.Transform.M22, p.Transform.M23, p.Transform.M24, p.Transform.M31, p.Transform.M32, p.Transform.M33, p.Transform.M34, p.Transform.M41, p.Transform.M42, p.Transform.M43, p.Transform.M44 }
                }).ToList()
            };
            Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(outPath))!);
            await File.WriteAllTextAsync(outPath, JsonSerializer.Serialize(payload, JsonOut), new UTF8Encoding(false));
            Console.WriteLine("WROTE " + outPath);
        }
        return 0;
    }
}
