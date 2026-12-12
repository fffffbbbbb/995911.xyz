using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace 游戏术语表维护工具
{
    public sealed class GlossaryFile
    {
        public int schemaVersion { get; set; }
        public SourceInfo source { get; set; }
        public List<TermEntry> terms { get; set; }
    }

    public sealed class SourceInfo
    {
        public string name { get; set; }
        public string url { get; set; }
        public string englishUrl { get; set; }
        public string file { get; set; }
        public string sha256 { get; set; }
        public string englishSha256 { get; set; }
        public long bytes { get; set; }
        public long englishBytes { get; set; }
        public int matchedKeys { get; set; }
        public int termCount { get; set; }
        public int indexedSourceKeys { get; set; }
        public string syncedAt { get; set; }
        public string notes { get; set; }
    }

    public sealed class TermEntry
    {
        public string english { get; set; }
        public string chinese { get; set; }
        public List<string> aliases { get; set; }
        public string category { get; set; }
        public string subCategory { get; set; }
        public List<string> sourceKeys { get; set; }
        public List<string> sourceValues { get; set; }
        public string reviewStatus { get; set; }
        public string notes { get; set; }
    }

    internal sealed class IniValue
    {
        public string Key;
        public string Value;
    }

    internal sealed class Candidate
    {
        public bool Selected;
        public string Category;
        public string English;
        public string Chinese;
        public string Key;
        public string Value;
    }

    internal sealed class TimeoutWebClient : WebClient
    {
        protected override WebRequest GetWebRequest(Uri address)
        {
            WebRequest request = base.GetWebRequest(address);
            request.Timeout = 20000;
            HttpWebRequest http = request as HttpWebRequest;
            if (http != null)
            {
                http.ReadWriteTimeout = 20000;
                http.UserAgent = "995911-Glossary-Maintenance/1.0";
            }
            return request;
        }
    }

    internal sealed class MainForm : Form
    {
        private const string ChineseSourceUrl = "https://raw.githubusercontent.com/StarCitizenToolBox/LocalizationData/main/chinese_(simplified)/global.ini";
        private const string EnglishSourceUrl = "https://raw.githubusercontent.com/Dymerz/StarCitizen-Localization/main/data/Localization/english/global.ini";
        private readonly string root;
        private readonly string defaultIniPath;
        private readonly string defaultGlossaryPath;
        private string loadedGlossaryPath;
        private byte[] baselineBytes;
        private byte[] candidateBytes;
        private byte[] candidateEnglishBytes;
        private string baselineText;
        private string candidateText;
        private string candidateEnglishText;
        private string candidateLabel = "尚未检查";
        private GlossaryFile glossary;
        private readonly List<Candidate> candidates = new List<Candidate>();
        private readonly DataGridView grid = new DataGridView();
        private readonly TextBox filterBox = new TextBox();
        private readonly Label statusLabel = new Label();
        private readonly Label glossaryLabel = new Label();
        private readonly Button checkButton = new Button();
        private readonly Button localButton = new Button();
        private readonly Button englishButton = new Button();

        public MainForm()
        {
            Text = "星际公民术语表更新器";
            Width = 1280;
            Height = 820;
            MinimumSize = new Size(1000, 650);
            StartPosition = FormStartPosition.CenterScreen;
            Font = new Font("Microsoft YaHei UI", 9F);

            string appFolder = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
            root = Directory.GetParent(appFolder).FullName;
            defaultIniPath = Path.Combine(root, "_本地化源", "global.ini");
            defaultGlossaryPath = Path.Combine(root, "脚本", "数据", "游戏术语表.json");
            loadedGlossaryPath = defaultGlossaryPath;

            BuildLayout();
            LoadInitialFiles();
        }

        private void BuildLayout()
        {
            var outer = new TableLayoutPanel();
            outer.Dock = DockStyle.Fill;
            outer.ColumnCount = 1;
            outer.RowCount = 4;
            outer.RowStyles.Add(new RowStyle(SizeType.Absolute, 106));
            outer.RowStyles.Add(new RowStyle(SizeType.Absolute, 76));
            outer.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            outer.RowStyles.Add(new RowStyle(SizeType.Absolute, 68));
            Controls.Add(outer);

            var intro = new Panel { Dock = DockStyle.Fill, Padding = new Padding(12, 8, 12, 4) };
            intro.Controls.Add(new Label
            {
                Text = "INI 术语更新与比对",
                Font = new Font("Microsoft YaHei UI", 16F, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(12, 8)
            });
            intro.Controls.Add(new Label
            {
                Text = "按资源键配对公开英文与简体中文 global.ini，扫描术语表中缺少的名称与专业词条。英文原文只取自英文 INI，不根据键名猜测。",
                AutoSize = false,
                Location = new Point(14, 42),
                Size = new Size(1190, 28),
                ForeColor = Color.DimGray
            });
            outer.Controls.Add(intro, 0, 0);

            var buttons = new FlowLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(10, 8, 10, 4), WrapContents = true };
            checkButton.Text = "检查最新中英 INI";
            checkButton.Width = 165;
            checkButton.Height = 36;
            checkButton.Click += CheckOnline;
            localButton.Text = "选择本地中文 INI";
            localButton.Width = 150;
            localButton.Height = 36;
            localButton.Click += OpenCandidateIni;
            englishButton.Text = "选择本地英文 INI";
            englishButton.Width = 150;
            englishButton.Height = 36;
            englishButton.Click += OpenCandidateEnglishIni;
            var loadGlossaryButton = new Button { Text = "载入现有术语表", Width = 150, Height = 36 };
            loadGlossaryButton.Click += LoadAnotherGlossary;
            var saveNewButton = new Button { Text = "另存为新术语表", Width = 150, Height = 36 };
            saveNewButton.Click += SaveAsNewGlossary;
            var saveCurrentButton = new Button { Text = "覆盖当前表（自动备份）", Width = 190, Height = 36 };
            saveCurrentButton.Click += SaveOverCurrentGlossary;
            var adoptButton = new Button { Text = "采用候选 INI 为本地源", Width = 190, Height = 36 };
            adoptButton.Click += AdoptCandidateAsBaseline;
            buttons.Controls.Add(checkButton);
            buttons.Controls.Add(localButton);
            buttons.Controls.Add(englishButton);
            buttons.Controls.Add(loadGlossaryButton);
            buttons.Controls.Add(saveNewButton);
            buttons.Controls.Add(saveCurrentButton);
            buttons.Controls.Add(adoptButton);
            outer.Controls.Add(buttons, 0, 1);

            var body = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 2, Padding = new Padding(10, 2, 10, 2) };
            body.RowStyles.Add(new RowStyle(SizeType.Absolute, 58));
            body.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            var meta = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 2 };
            meta.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));
            meta.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));
            glossaryLabel.Text = "术语表：读取中…";
            glossaryLabel.Dock = DockStyle.Fill;
            glossaryLabel.TextAlign = ContentAlignment.MiddleLeft;
            statusLabel.Text = "INI：读取中…";
            statusLabel.Dock = DockStyle.Fill;
            statusLabel.TextAlign = ContentAlignment.MiddleLeft;
            meta.Controls.Add(glossaryLabel, 0, 0);
            meta.Controls.Add(statusLabel, 1, 0);
            var filterLabel = new Label { Text = "筛选候选：", Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleLeft };
            filterBox.Dock = DockStyle.Fill;
            filterBox.Margin = new Padding(0, 5, 8, 5);
            filterBox.TextChanged += delegate { PopulateGrid(); };
            meta.Controls.Add(filterLabel, 0, 1);
            meta.Controls.Add(filterBox, 1, 1);
            body.Controls.Add(meta, 0, 0);

            ConfigureGrid();
            body.Controls.Add(grid, 0, 1);
            outer.Controls.Add(body, 0, 2);

            var footer = new Label
            {
                Dock = DockStyle.Fill,
                Padding = new Padding(12, 8, 12, 4),
                ForeColor = Color.DimGray,
                Text = "勾选候选行并修订英文列后再保存。所有新词默认标记“待人工复核”；工具不会自动翻译，也不会自动覆盖 global.ini。"
            };
            outer.Controls.Add(footer, 0, 3);
        }

        private void ConfigureGrid()
        {
            grid.Dock = DockStyle.Fill;
            grid.AllowUserToAddRows = false;
            grid.AllowUserToDeleteRows = false;
            grid.AutoGenerateColumns = false;
            grid.AutoSizeRowsMode = DataGridViewAutoSizeRowsMode.AllCells;
            grid.RowHeadersVisible = false;
            grid.SelectionMode = DataGridViewSelectionMode.FullRowSelect;
            grid.EditMode = DataGridViewEditMode.EditOnKeystrokeOrF2;
            grid.Columns.Add(new DataGridViewCheckBoxColumn { HeaderText = "加入", Width = 50, Name = "selected" });
            grid.Columns.Add(new DataGridViewTextBoxColumn { HeaderText = "分类", Width = 120, Name = "category" });
            grid.Columns.Add(new DataGridViewTextBoxColumn { HeaderText = "英文词条（可编辑）", Width = 230, Name = "english" });
            grid.Columns.Add(new DataGridViewTextBoxColumn { HeaderText = "INI 中文值", Width = 300, Name = "chinese", ReadOnly = true });
            grid.Columns.Add(new DataGridViewTextBoxColumn { HeaderText = "INI 源键（中英同键配对）", Width = 300, Name = "key", ReadOnly = true });
            grid.Columns.Add(new DataGridViewTextBoxColumn { HeaderText = "中文 INI 原值", AutoSizeMode = DataGridViewAutoSizeColumnMode.Fill, Name = "value", ReadOnly = true });
            grid.CurrentCellDirtyStateChanged += delegate
            {
                if (grid.IsCurrentCellDirty) grid.CommitEdit(DataGridViewDataErrorContexts.Commit);
            };
            grid.CellValueChanged += GridCellValueChanged;
            grid.CellEndEdit += GridCellEndEdit;
            grid.DataError += delegate(object sender, DataGridViewDataErrorEventArgs e) { e.ThrowException = false; };
        }

        private void LoadInitialFiles()
        {
            try
            {
                if (File.Exists(defaultIniPath))
                {
                    baselineBytes = File.ReadAllBytes(defaultIniPath);
                    baselineText = DecodeUtf8(baselineBytes);
                    candidateBytes = baselineBytes;
                    candidateText = baselineText;
                    candidateLabel = "本地 global.ini";
                    statusLabel.Text = "本地 INI：" + baselineBytes.Length + " 字节；SHA-256 " + Sha256(baselineBytes).Substring(0, 16) + "…";
                }
                else statusLabel.Text = "未找到 _本地化源\\global.ini，请选择 INI 文件。";
            }
            catch (Exception ex) { statusLabel.Text = "读取 INI 失败：" + ex.Message; }

            try
            {
                if (File.Exists(defaultGlossaryPath))
                {
                    glossary = ReadGlossary(defaultGlossaryPath);
                    loadedGlossaryPath = defaultGlossaryPath;
                    glossaryLabel.Text = "术语表：" + glossary.terms.Count + " 条 · " + defaultGlossaryPath;
                }
                else
                {
                    glossary = EmptyGlossary();
                    glossaryLabel.Text = "术语表尚未生成：" + defaultGlossaryPath;
                }
            }
            catch (Exception ex)
            {
                glossary = EmptyGlossary();
                glossaryLabel.Text = "读取术语表失败：" + ex.Message;
            }
            ScanCandidates();
        }

        private void CheckOnline(object sender, EventArgs e)
        {
            SetBusy(true);
            statusLabel.Text = "正在从 GitHub 读取英文和简体中文 global.ini…";
            System.Threading.ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072;
                    byte[] chineseBytes;
                    byte[] englishBytes;
                    using (var client = new TimeoutWebClient()) chineseBytes = client.DownloadData(ChineseSourceUrl);
                    using (var client = new TimeoutWebClient()) englishBytes = client.DownloadData(EnglishSourceUrl);
                    string chineseText = DecodeUtf8(chineseBytes);
                    string englishText = DecodeUtf8(englishBytes);
                    int pairedKeys = CountMatchingKeys(chineseText, englishText);
                    BeginInvoke((MethodInvoker)delegate
                    {
                        SetCandidate(chineseBytes, chineseText, englishBytes, englishText, "GitHub 最新中英 INI · 同键 " + pairedKeys.ToString("N0") + " 条");
                        SetBusy(false);
                    });
                }
                catch (Exception ex)
                {
                    BeginInvoke((MethodInvoker)delegate
                    {
                        statusLabel.Text = "GitHub 获取失败：" + ex.Message;
                        SetBusy(false);
                    });
                }
            });
        }

        private void OpenCandidateIni(object sender, EventArgs e)
        {
            using (var dialog = new OpenFileDialog())
            {
                dialog.Title = "选择待比对的 global.ini";
                dialog.Filter = "INI 文件 (*.ini)|*.ini|所有文件 (*.*)|*.*";
                dialog.InitialDirectory = Directory.Exists(Path.Combine(root, "_本地化源")) ? Path.Combine(root, "_本地化源") : root;
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                try
                {
                    byte[] bytes = File.ReadAllBytes(dialog.FileName);
                    SetCandidate(bytes, DecodeUtf8(bytes), null, null, "本地中文 INI · " + dialog.FileName);
                }
                catch (Exception ex) { MessageBox.Show(this, "读取所选 INI 失败：\n" + ex.Message, "读取失败", MessageBoxButtons.OK, MessageBoxIcon.Error); }
            }
        }

        private void OpenCandidateEnglishIni(object sender, EventArgs e)
        {
            if (candidateBytes == null)
            {
                MessageBox.Show(this, "请先载入中文 global.ini，再选择与它对应的英文文件。", "先选择中文 INI", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            using (var dialog = new OpenFileDialog())
            {
                dialog.Title = "选择与候选中文 INI 对应的英文 global.ini";
                dialog.Filter = "INI 文件 (*.ini)|*.ini|所有文件 (*.*)|*.*";
                dialog.InitialDirectory = Directory.Exists(Path.Combine(root, "_本地化源")) ? Path.Combine(root, "_本地化源") : root;
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                try
                {
                    byte[] bytes = File.ReadAllBytes(dialog.FileName);
                    SetCandidate(candidateBytes, candidateText, bytes, DecodeUtf8(bytes), "本地中英 INI · 英文文件 " + dialog.FileName);
                }
                catch (Exception ex) { MessageBox.Show(this, "读取英文 INI 失败：\n" + ex.Message, "读取失败", MessageBoxButtons.OK, MessageBoxIcon.Error); }
            }
        }

        private void LoadAnotherGlossary(object sender, EventArgs e)
        {
            using (var dialog = new OpenFileDialog())
            {
                dialog.Title = "载入已有术语表 JSON";
                dialog.Filter = "JSON 文件 (*.json)|*.json|所有文件 (*.*)|*.*";
                dialog.InitialDirectory = Path.GetDirectoryName(defaultGlossaryPath);
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                try
                {
                    glossary = ReadGlossary(dialog.FileName);
                    loadedGlossaryPath = dialog.FileName;
                    glossaryLabel.Text = "术语表：" + glossary.terms.Count + " 条 · " + loadedGlossaryPath;
                    ScanCandidates();
                }
                catch (Exception ex) { MessageBox.Show(this, "术语表读取失败：\n" + ex.Message, "读取失败", MessageBoxButtons.OK, MessageBoxIcon.Error); }
            }
        }

        private void SetCandidate(byte[] bytes, string text, byte[] englishBytes, string englishText, string label)
        {
            candidateBytes = bytes;
            candidateText = text;
            candidateEnglishBytes = englishBytes;
            candidateEnglishText = englishText;
            candidateLabel = label;
            string oldHash = baselineBytes == null ? "无本地基线" : Sha256(baselineBytes);
            string newHash = Sha256(candidateBytes);
            string relation = oldHash == newHash ? "与本地源相同" : "与本地源不同，待比对";
            statusLabel.Text = label + " · " + bytes.Length + " 字节 · SHA-256 " + newHash.Substring(0, 16) + "… · " + relation;
            ScanCandidates();
        }

        private void ScanCandidates()
        {
            candidates.Clear();
            if (String.IsNullOrEmpty(candidateText)) { PopulateGrid(); return; }
            Dictionary<string, IniValue> after = ParseIni(candidateText);
            Dictionary<string, IniValue> english = ParseIni(candidateEnglishText ?? "");
            var existingPairs = new HashSet<string>(StringComparer.Ordinal);
            if (glossary != null && glossary.terms != null)
            {
                foreach (TermEntry term in glossary.terms) existingPairs.Add(GlossaryPairKey(term.english, term.chinese));
            }
            if (String.IsNullOrEmpty(candidateEnglishText))
            {
                PopulateGrid();
                statusLabel.Text = candidateLabel + " · 英文 global.ini 未载入；请选择对应版本的英文 INI，才能按同键生成准确英汉词条。";
                return;
            }
            foreach (KeyValuePair<string, IniValue> pair in after)
            {
                IniValue englishValue;
                bool hasEnglish = english.TryGetValue(pair.Key, out englishValue) && !String.IsNullOrWhiteSpace(englishValue.Value);
                if (!hasEnglish || !LooksLikeTermKey(pair.Key) || pair.Value.Value.Length > 180 || englishValue.Value.Length > 180) continue;
                if (pair.Value.Value.IndexOf("~mission", StringComparison.OrdinalIgnoreCase) >= 0 || pair.Value.Value.IndexOf("%", StringComparison.Ordinal) >= 0) continue;
                if (existingPairs.Contains(GlossaryPairKey(englishValue.Value, pair.Value.Value))) continue;
                candidates.Add(new Candidate
                {
                    Selected = false,
                    Category = CategoryFor(pair.Key),
                    English = englishValue.Value,
                    Chinese = pair.Value.Value,
                    Key = pair.Key,
                    Value = pair.Value.Value
                });
            }
            candidates.Sort(delegate(Candidate a, Candidate b) { return StringComparer.OrdinalIgnoreCase.Compare(a.Key, b.Key); });
            PopulateGrid();
            string digest = candidateBytes == null ? "无 SHA-256" : Sha256(candidateBytes).Substring(0, 16) + "…";
            string relation = candidateBytes == null || baselineBytes == null ? "无本地基线" : (Sha256(candidateBytes) == Sha256(baselineBytes) ? "与本地源相同" : "与本地源不同");
            string englishDigest = candidateEnglishBytes == null ? "英文源未载入" : "英文 SHA-256 " + Sha256(candidateEnglishBytes).Substring(0, 12) + "…";
            statusLabel.Text = candidateLabel + " · 中文 SHA-256 " + digest + " · " + englishDigest + " · " + relation + " · 术语表缺少候选 " + candidates.Count + " 条";
        }

        private static string GlossaryPairKey(string english, string chinese)
        {
            return (english ?? "").Trim().ToLowerInvariant() + "\u001f" + (chinese ?? "").Trim();
        }

        private void PopulateGrid()
        {
            if (grid.Columns.Count == 0) return;
            grid.Rows.Clear();
            string query = (filterBox.Text ?? "").Trim();
            foreach (Candidate item in candidates)
            {
                if (query.Length > 0 && item.Key.IndexOf(query, StringComparison.OrdinalIgnoreCase) < 0 && item.English.IndexOf(query, StringComparison.OrdinalIgnoreCase) < 0 && item.Chinese.IndexOf(query, StringComparison.OrdinalIgnoreCase) < 0) continue;
                int rowIndex = grid.Rows.Add(item.Selected, item.Category, item.English, item.Chinese, item.Key, item.Value);
                grid.Rows[rowIndex].Tag = item;
            }
        }

        private void GridCellValueChanged(object sender, DataGridViewCellEventArgs e)
        {
            if (e.RowIndex < 0 || e.ColumnIndex < 0) return;
            Candidate item = grid.Rows[e.RowIndex].Tag as Candidate;
            if (item == null) return;
            if (grid.Columns[e.ColumnIndex].Name == "selected") item.Selected = Convert.ToBoolean(grid.Rows[e.RowIndex].Cells[e.ColumnIndex].Value ?? false);
            if (grid.Columns[e.ColumnIndex].Name == "english") item.English = Convert.ToString(grid.Rows[e.RowIndex].Cells[e.ColumnIndex].Value ?? "").Trim();
            if (grid.Columns[e.ColumnIndex].Name == "category") item.Category = Convert.ToString(grid.Rows[e.RowIndex].Cells[e.ColumnIndex].Value ?? "其他").Trim();
        }

        private void GridCellEndEdit(object sender, DataGridViewCellEventArgs e)
        {
            GridCellValueChanged(sender, e);
        }

        private void SaveAsNewGlossary(object sender, EventArgs e)
        {
            using (var dialog = new SaveFileDialog())
            {
                dialog.Title = "另存为新版本术语表";
                dialog.Filter = "JSON 文件 (*.json)|*.json";
                dialog.InitialDirectory = Path.GetDirectoryName(defaultGlossaryPath);
                dialog.FileName = "游戏术语表_更新版.json";
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                SaveGlossary(dialog.FileName, false);
            }
        }

        private void SaveOverCurrentGlossary(object sender, EventArgs e)
        {
            if (glossary == null) glossary = EmptyGlossary();
            DialogResult answer = MessageBox.Show(this,
                "将所选候选合并到：\n" + loadedGlossaryPath + "\n\n已有文件会先生成带时间戳的备份。是否继续？",
                "覆盖当前术语表", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (answer != DialogResult.Yes) return;
            SaveGlossary(loadedGlossaryPath, true);
        }

        private void SaveGlossary(string path, bool makeBackup)
        {
            try
            {
                List<Candidate> selected = candidates.Where(delegate(Candidate c) { return c.Selected; }).ToList();
                foreach (Candidate candidate in selected)
                {
                    if (String.IsNullOrWhiteSpace(candidate.English) || String.IsNullOrWhiteSpace(candidate.Chinese))
                    {
                        MessageBox.Show(this, "已勾选条目存在空的英文或中文词条，请补全后再保存。", "资料不完整", MessageBoxButtons.OK, MessageBoxIcon.Information);
                        return;
                    }
                }
                if (glossary == null) glossary = EmptyGlossary();
                if (glossary.terms == null) glossary.terms = new List<TermEntry>();
                foreach (Candidate candidate in selected) MergeCandidate(candidate);
                if (candidateBytes != null)
                {
                    glossary.source = glossary.source ?? new SourceInfo();
                    glossary.source.name = "StarCitizenToolBox 简体中文 + Dymerz 英文 global.ini";
                    glossary.source.url = ChineseSourceUrl;
                    glossary.source.englishUrl = EnglishSourceUrl;
                    glossary.source.file = candidateLabel;
                    glossary.source.sha256 = Sha256(candidateBytes);
                    glossary.source.bytes = candidateBytes.Length;
                    if (candidateEnglishBytes != null)
                    {
                        glossary.source.englishSha256 = Sha256(candidateEnglishBytes);
                        glossary.source.englishBytes = candidateEnglishBytes.Length;
                        glossary.source.matchedKeys = CountMatchingKeys(candidateText, candidateEnglishText);
                    }
                    glossary.source.termCount = glossary.terms.Count;
                glossary.source.indexedSourceKeys = glossary.terms.SelectMany(delegate(TermEntry term) { return term.sourceKeys ?? new List<string>(); }).Distinct(StringComparer.OrdinalIgnoreCase).Count();
                    glossary.source.syncedAt = DateTime.UtcNow.ToString("o");
                    glossary.source.notes = "英文和中文按两份公开 global.ini 中相同资源键直接配对；实际译法仍需人工复核。";
                }
                string json = PrettyJson(new JavaScriptSerializer { MaxJsonLength = Int32.MaxValue }.Serialize(glossary));
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                if (makeBackup && File.Exists(path))
                {
                    string backup = path + ".备份-" + DateTime.Now.ToString("yyyyMMdd-HHmmss");
                    File.Copy(path, backup, false);
                }
                File.WriteAllText(path, json, new UTF8Encoding(false));
                loadedGlossaryPath = path;
                glossaryLabel.Text = "术语表：" + glossary.terms.Count + " 条 · " + path;
                MessageBox.Show(this, "已保存术语表。新增/合并 " + selected.Count + " 条；这些条目保留“待人工复核”状态。", "保存完成", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex) { MessageBox.Show(this, "保存失败：\n" + ex.Message, "保存失败", MessageBoxButtons.OK, MessageBoxIcon.Error); }
        }

        private void MergeCandidate(Candidate candidate)
        {
            TermEntry existing = glossary.terms.FirstOrDefault(delegate(TermEntry term)
            {
                return String.Equals((term.english ?? "").Trim(), candidate.English.Trim(), StringComparison.OrdinalIgnoreCase)
                    && String.Equals((term.chinese ?? "").Trim(), candidate.Chinese.Trim(), StringComparison.Ordinal);
            });
            if (existing == null)
            {
                existing = new TermEntry
                {
                    english = candidate.English.Trim(),
                    chinese = candidate.Chinese.Trim(),
                    aliases = new List<string>(),
                    category = String.IsNullOrWhiteSpace(candidate.Category) ? "其他" : candidate.Category,
                    sourceKeys = new List<string> { candidate.Key },
                    sourceValues = new List<string> { candidate.Value },
                    reviewStatus = "待人工复核",
                    notes = "英文与中文取自相同 INI 资源键；请人工核对上下文和译法。"
                };
                glossary.terms.Add(existing);
            }
            if (existing.sourceKeys == null) existing.sourceKeys = new List<string>();
            if (!existing.sourceKeys.Contains(candidate.Key)) existing.sourceKeys.Add(candidate.Key);
            if (existing.sourceValues == null) existing.sourceValues = new List<string>();
            if (!existing.sourceValues.Contains(candidate.Value)) existing.sourceValues.Add(candidate.Value);
            List<TermEntry> translations = glossary.terms.Where(delegate(TermEntry term)
            {
                return String.Equals((term.english ?? "").Trim(), candidate.English.Trim(), StringComparison.OrdinalIgnoreCase);
            }).ToList();
            if (translations.Select(delegate(TermEntry term) { return term.chinese; }).Distinct(StringComparer.Ordinal).Count() > 1)
            {
                foreach (TermEntry term in translations)
                {
                    term.reviewStatus = "同一英文多译法需复核";
                    const string note = "同一英文对应多个中文译法，保留各源键译文供复核。";
                    if ((term.notes ?? "").IndexOf(note, StringComparison.Ordinal) < 0)
                        term.notes = String.IsNullOrWhiteSpace(term.notes) ? note : term.notes + " " + note;
                }
            }
        }

        private void AdoptCandidateAsBaseline(object sender, EventArgs e)
        {
            if (candidateBytes == null) { MessageBox.Show(this, "请先检查 GitHub 或选择一个候选 INI。", "尚无候选文件", MessageBoxButtons.OK, MessageBoxIcon.Information); return; }
            if (String.IsNullOrEmpty(defaultIniPath)) return;
            DialogResult answer = MessageBox.Show(this,
                "将候选 INI 写入项目的 _本地化源\\global.ini。现有文件会先备份。\n候选来源：" + candidateLabel + "\n是否继续？",
                "更新本地 INI", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (answer != DialogResult.Yes) return;
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(defaultIniPath));
                if (File.Exists(defaultIniPath)) File.Copy(defaultIniPath, defaultIniPath + ".备份-" + DateTime.Now.ToString("yyyyMMdd-HHmmss"), false);
                File.WriteAllBytes(defaultIniPath, candidateBytes);
                baselineBytes = (byte[])candidateBytes.Clone();
                baselineText = candidateText;
                statusLabel.Text = "本地 INI 已更新并备份；SHA-256 " + Sha256(baselineBytes).Substring(0, 16) + "…";
                ScanCandidates();
            }
            catch (Exception ex) { MessageBox.Show(this, "更新本地 INI 失败：\n" + ex.Message, "更新失败", MessageBoxButtons.OK, MessageBoxIcon.Error); }
        }

        private void SetBusy(bool busy)
        {
            checkButton.Enabled = !busy;
            localButton.Enabled = !busy;
            englishButton.Enabled = !busy;
            Cursor = busy ? Cursors.WaitCursor : Cursors.Default;
        }

        private GlossaryFile ReadGlossary(string path)
        {
            string json = File.ReadAllText(path, Encoding.UTF8);
            var parsed = new JavaScriptSerializer { MaxJsonLength = Int32.MaxValue }.Deserialize<GlossaryFile>(json);
            if (parsed == null) throw new InvalidDataException("JSON 内容为空。");
            if (parsed.terms == null) parsed.terms = new List<TermEntry>();
            return parsed;
        }

        private GlossaryFile EmptyGlossary()
        {
            return new GlossaryFile
            {
                schemaVersion = 1,
                source = new SourceInfo { name = "StarCitizenToolBox 简体中文 + Dymerz 英文 global.ini", url = ChineseSourceUrl, englishUrl = EnglishSourceUrl, file = "_本地化源/global.ini", notes = "英文和中文按相同资源键配对；实际译法仍需人工复核。" },
                terms = new List<TermEntry>()
            };
        }

        private static Dictionary<string, IniValue> ParseIni(string text)
        {
            var result = new Dictionary<string, IniValue>(StringComparer.OrdinalIgnoreCase);
            using (var reader = new StringReader(text))
            {
                string line;
                while ((line = reader.ReadLine()) != null)
                {
                    string trimmed = line.Trim();
                    if (trimmed.Length == 0 || trimmed.StartsWith(";", StringComparison.Ordinal) || trimmed.StartsWith("#", StringComparison.Ordinal)) continue;
                    int equals = line.IndexOf('=');
                    if (equals <= 0) continue;
                    string rawKey = line.Substring(0, equals).Trim();
                    int parameter = rawKey.IndexOf(',');
                    string key = (parameter >= 0 ? rawKey.Substring(0, parameter) : rawKey).Trim();
                    if (key.Length == 0) continue;
                    result[key] = new IniValue { Key = key, Value = line.Substring(equals + 1).TrimEnd('\r') };
                }
            }
            return result;
        }

        private static int CountMatchingKeys(string chineseText, string englishText)
        {
            Dictionary<string, IniValue> chinese = ParseIni(chineseText ?? "");
            Dictionary<string, IniValue> english = ParseIni(englishText ?? "");
            int count = 0;
            foreach (string key in chinese.Keys) if (english.ContainsKey(key)) count++;
            return count;
        }

        private static bool LooksLikeTermKey(string key)
        {
            string[] markers = { "Item_Name", "Vehicle_Name", "Items_Commodities_", "Items_Name", "item_Type", "manufacturer_name", "shop_name", "area_map_", "RepUI_Name", "RepStanding_", "ui_pregame", "Hints_", "Quantum", "Salvage", "Mining", "TractorBeam", "Cargo", "Insurance", "Crimestat", "CrimeStat", "Hangar", "Contract", "JumpPoint", "Location", "Ship", "Armor", "Weapon", "UEE", "ASOP", "mobiGlas", "Orison", "Stanton", "Pyro", "Nyx", "MicroTech", "NewBabbage", "GrimHEX", "ArcCorp", "Crusader", "Hurston", "Crime", "BHG_", "Blueprint", "Schematic", "Currency", "UEC", "aUEC", "REC", "FreightElevator", "Mission", "medical", "PIT_", "Freight", "Crafting", "Manufacturer", "ATC_" };
            foreach (string marker in markers) if (key.IndexOf(marker, StringComparison.OrdinalIgnoreCase) >= 0) return true;
            return Regex.IsMatch(key, "(?:_Name|_Title|_Label|_Type|_Header|_Action|_Status|_Mode|_Option|_Prompt)$", RegexOptions.IgnoreCase);
        }

        private static string CategoryFor(string key)
        {
            if (ContainsAny(key, "Item_Name"))
            {
                if (ContainsAny(key, "Schematic", "Blueprint", "Crafting")) return "蓝图与制造";
                if (ContainsAny(key, "Paint", "Livery", "Decal")) return "涂装与外观";
                if (ContainsAny(key, "Weapon", "Pistol", "Rifle", "Shotgun", "SMG", "Ammo", "Grenade", "Missile", "Torpedo", "Cannon", "Gun")) return "枪械、武器与弹药";
                if (ContainsAny(key, "Armor", "Armour", "Helmet", "Undersuit", "Backpack", "Clothing", "Glove")) return "护甲与服装";
                if (ContainsAny(key, "QuantumDrive", "Cooler", "Shield", "PowerPlant", "Thruster", "Radar", "Avionics", "Tractor", "Salvage", "Mining", "Turret", "Battery", "LifeSupport", "JumpDrive")) return "舰船配件";
                if (ContainsAny(key, "Commodity", "Cargo", "Food", "Drink", "Medical", "Consumable", "Ore", "Resource")) return "货物与消耗品";
                return "装备与游戏物品";
            }
            if (ContainsAny(key, "Vehicle_Name")) return "舰船与载具";
            if (ContainsAny(key, "Items_Commodities")) return "货物与消耗品";
            if (ContainsAny(key, "Items_Name")) return "物品与库存";
            if (ContainsAny(key, "item_Type")) return "物品类别";
            if (ContainsAny(key, "manufacturer_name", "manufacturer_Name")) return "制造商";
            if (ContainsAny(key, "shop_name")) return "商店与市场";
            if (ContainsAny(key, "area_map_", "Stanton", "Pyro", "Nyx", "NewBabbage", "GrimHEX", "Orison", "JumpPoint", "Location", "ui_pregame", "ATC_")) return "星系与地点";
            if (ContainsAny(key, "RepStanding_")) return "阵营声望与等级";
            if (ContainsAny(key, "RepUI_Name", "BountyHuntersGuild", "Advocacy", "Crusader", "Hurston", "ArcCorp", "microTech", "NineTails", "Klescher", "CDF")) return "阵营与组织";
            if (ContainsAny(key, "Hints_")) return "游戏机制与操作";
            if (ContainsAny(key, "Currency", "UEC", "aUEC", "REC", "Merit")) return "货币与经济";
            if (ContainsAny(key, "Blueprint", "Schematic", "Crafting")) return "蓝图与制造";
            if (ContainsAny(key, "Weapon", "Firearm", "Ammo", "Ballistic", "Ordnance")) return "枪械、武器与弹药";
            if (ContainsAny(key, "Armor", "Armour", "Helmet", "Undersuit", "Backpack")) return "护甲与服装";
            if (ContainsAny(key, "PowerPlant", "Shield", "Cooler", "Thruster", "Radar", "Avionics", "Quantum", "TractorBeam")) return "舰船配件与载具系统";
            if (ContainsAny(key, "Salvage", "Mining")) return "采矿与打捞";
            if (ContainsAny(key, "Quantum", "TractorBeam")) return "飞行与导航";
            if (ContainsAny(key, "Cargo", "Commodity", "SCU")) return "货物与消耗品";
            if (ContainsAny(key, "Contract", "BHG_", "Crime", "Crimestat", "Mission")) return "任务与声望";
            if (ContainsAny(key, "ASOP", "Hangar", "Insurance", "Ship", "Vehicle")) return "舰船与机库";
            if (ContainsAny(key, "mobiGlas", "PIT_")) return "界面与设备";
            return "其他";
        }

        private static bool ContainsAny(string value, params string[] pieces)
        {
            foreach (string piece in pieces) if (value.IndexOf(piece, StringComparison.OrdinalIgnoreCase) >= 0) return true;
            return false;
        }

        private static string DecodeUtf8(byte[] bytes)
        {
            return new UTF8Encoding(false, true).GetString(bytes);
        }

        private static string Sha256(byte[] bytes)
        {
            using (SHA256 sha = SHA256.Create())
            {
                byte[] hash = sha.ComputeHash(bytes);
                var builder = new StringBuilder(hash.Length * 2);
                foreach (byte b in hash) builder.Append(b.ToString("x2"));
                return builder.ToString();
            }
        }

        private static string PrettyJson(string compact)
        {
            var output = new StringBuilder();
            int indent = 0;
            bool inString = false;
            bool escape = false;
            for (int i = 0; i < compact.Length; i++)
            {
                char c = compact[i];
                if (inString)
                {
                    output.Append(c);
                    if (escape) escape = false;
                    else if (c == '\\') escape = true;
                    else if (c == '"') inString = false;
                    continue;
                }
                if (c == '"') { inString = true; output.Append(c); }
                else if (c == '{' || c == '[') { output.Append(c); output.AppendLine(); indent++; AppendIndent(output, indent); }
                else if (c == '}' || c == ']') { output.AppendLine(); indent = Math.Max(0, indent - 1); AppendIndent(output, indent); output.Append(c); }
                else if (c == ',') { output.Append(c); output.AppendLine(); AppendIndent(output, indent); }
                else if (c == ':') output.Append(": ");
                else if (!Char.IsWhiteSpace(c)) output.Append(c);
            }
            return output.ToString() + Environment.NewLine;
        }

        private static void AppendIndent(StringBuilder output, int indent)
        {
            output.Append(' ', indent * 2);
        }
    }

    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }
}
