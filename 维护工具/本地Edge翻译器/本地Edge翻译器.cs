using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;

namespace 星际公民本机翻译器
{
    internal sealed class MainForm : Form
    {
        private const string ChineseSourceUrl = "https://raw.githubusercontent.com/StarCitizenToolBox/LocalizationData/main/chinese_(simplified)/global.ini";
        private const string EnglishSourceUrl = "https://raw.githubusercontent.com/Dymerz/StarCitizen-Localization/main/data/Localization/english/global.ini";
        private readonly string projectRoot;
        private readonly string cacheRoot;
        private readonly string glossaryPath;
        private readonly string localIniPath;
        private readonly Label status = new Label();
        private readonly Label rootLabel = new Label();
        private readonly Button openButton = new Button();
        private TcpListener listener;
        private volatile bool running;
        private int port;
        private string pageUrl;

        public MainForm()
        {
            Text = "星际公民本机翻译器 · 本地服务";
            Width = 720;
            Height = 330;
            MinimumSize = new Size(640, 300);
            StartPosition = FormStartPosition.CenterScreen;
            Font = new Font("Microsoft YaHei UI", 9F);
            projectRoot = FindProjectRoot(AppDomain.CurrentDomain.BaseDirectory);
            glossaryPath = Path.Combine(projectRoot, "脚本", "数据", "游戏术语表.json");
            localIniPath = Path.Combine(projectRoot, "_本地化源", "global.ini");
            cacheRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "StarCitizenLocalTranslator", "ini");
            BuildLayout();
            Shown += delegate { StartLocalApp(); };
            FormClosing += StopService;
        }

        private void BuildLayout()
        {
            var outer = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(22), RowCount = 4, ColumnCount = 1 };
            outer.RowStyles.Add(new RowStyle(SizeType.Absolute, 44));
            outer.RowStyles.Add(new RowStyle(SizeType.Absolute, 62));
            outer.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            outer.RowStyles.Add(new RowStyle(SizeType.Absolute, 48));
            Controls.Add(outer);
            outer.Controls.Add(new Label
            {
                Text = "本机翻译页面正在由 Edge 运行",
                Font = new Font("Microsoft YaHei UI", 15F, FontStyle.Bold),
                Dock = DockStyle.Fill,
                TextAlign = ContentAlignment.MiddleLeft
            }, 0, 0);
            rootLabel.Text = "项目目录：" + projectRoot + "\r\n术语表：" + (File.Exists(glossaryPath) ? "已找到" : "未找到，可在页面中载入 JSON") + "　·　本地中文 INI：" + (File.Exists(localIniPath) ? "已找到" : "未找到，可从网络拉取") ;
            rootLabel.Dock = DockStyle.Fill;
            rootLabel.ForeColor = Color.DimGray;
            outer.Controls.Add(rootLabel, 0, 1);

            var actions = new FlowLayoutPanel { Dock = DockStyle.Fill, FlowDirection = FlowDirection.LeftToRight, WrapContents = true };
            openButton.Text = "打开翻译器页面";
            openButton.Width = 175;
            openButton.Height = 38;
            openButton.Click += delegate { OpenEdgePage(); };
            var openFolder = new Button { Text = "打开项目目录", Width = 145, Height = 38 };
            openFolder.Click += delegate
            {
                try { Process.Start("explorer.exe", projectRoot); }
                catch (Exception ex) { MessageBox.Show(this, ex.Message, "无法打开目录", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            };
            var stopButton = new Button { Text = "停止本地服务", Width = 145, Height = 38 };
            stopButton.Click += delegate { StopListener(); status.Text = "本地服务已停止。关闭此窗口后，翻译器页面将无法继续读取文件。"; openButton.Enabled = false; };
            actions.Controls.Add(openButton);
            actions.Controls.Add(openFolder);
            actions.Controls.Add(stopButton);
            outer.Controls.Add(actions, 0, 2);
            status.Text = "正在启动 127.0.0.1 本地服务…";
            status.Dock = DockStyle.Fill;
            status.ForeColor = Color.DarkSlateGray;
            outer.Controls.Add(status, 0, 3);
        }

        private void StartLocalApp()
        {
            try
            {
                listener = new TcpListener(IPAddress.Loopback, 0);
                listener.Start();
                port = ((IPEndPoint)listener.LocalEndpoint).Port;
                pageUrl = "http://127.0.0.1:" + port + "/";
                running = true;
                Task.Run((Func<Task>)AcceptLoop);
                status.Text = "本地服务已就绪：" + pageUrl + "　翻译内容只在此电脑处理。";
                OpenEdgePage();
            }
            catch (Exception ex)
            {
                status.Text = "本地服务启动失败：" + ex.Message;
                MessageBox.Show(this, "无法启动本地页面服务：\n" + ex.Message, "启动失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private void OpenEdgePage()
        {
            if (!running || String.IsNullOrEmpty(pageUrl)) return;
            string edge = FindEdge();
            if (edge == null)
            {
                MessageBox.Show(this, "没有找到 Microsoft Edge。请先安装或更新 Edge，再打开本机翻译器。", "需要 Microsoft Edge", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }
            try
            {
                var info = new ProcessStartInfo(edge, "--app=\"" + pageUrl + "\" --no-first-run --no-default-browser-check");
                info.UseShellExecute = false;
                Process.Start(info);
                status.Text = "翻译器已在 Edge 应用窗口打开。此窗口需保持运行，直到翻译完成。";
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, "无法启动 Edge：\n" + ex.Message, "打开失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private async Task AcceptLoop()
        {
            while (running)
            {
                TcpClient client = null;
                try
                {
                    client = await listener.AcceptTcpClientAsync().ConfigureAwait(false);
                    TcpClient accepted = client;
                    Task.Run(() => HandleClient(accepted));
                }
                catch (ObjectDisposedException) { break; }
                catch (Exception)
                {
                    if (client != null) client.Close();
                    if (!running) break;
                }
            }
        }

        private void HandleClient(TcpClient client)
        {
            using (client)
            using (NetworkStream stream = client.GetStream())
            {
                stream.ReadTimeout = 15000;
                string path = "/";
                try
                {
                    using (var reader = new StreamReader(stream, Encoding.ASCII, false, 4096, true))
                    {
                        string request = reader.ReadLine();
                        if (!String.IsNullOrEmpty(request))
                        {
                            string[] parts = request.Split(' ');
                            if (parts.Length > 1) path = parts[1].Split('?')[0];
                        }
                        string header;
                        do { header = reader.ReadLine(); } while (!String.IsNullOrEmpty(header));
                    }
                    byte[] body;
                    string type;
                    int code = 200;
                    if (path == "/" || path == "/index.html")
                    {
                        body = ReadEmbeddedPage();
                        type = "text/html; charset=utf-8";
                    }
                    else if (path == "/api/bootstrap")
                    {
                        body = Utf8(Json(new Dictionary<string, object>
                        {
                            { "projectRoot", projectRoot }, { "glossaryPath", glossaryPath }, { "localIniPath", localIniPath },
                            { "hasGlossary", File.Exists(glossaryPath) }, { "hasLocalIni", File.Exists(localIniPath) },
                            { "latestIniCached", File.Exists(Path.Combine(cacheRoot, "global.zh.ini")) && File.Exists(Path.Combine(cacheRoot, "global.en.ini")) },
                            { "latestIniMeta", ReadJsonIfPresent(Path.Combine(cacheRoot, "latest.json")) }
                        }));
                        type = "application/json; charset=utf-8";
                    }
                    else if (path == "/api/glossary")
                    {
                        body = ReadFileOrNotFound(glossaryPath, out code);
                        type = "application/json; charset=utf-8";
                    }
                    else if (path == "/api/local-ini-zh")
                    {
                        body = ReadFileOrNotFound(localIniPath, out code);
                        type = "text/plain; charset=utf-8";
                    }
                    else if (path == "/api/latest-ini-zh")
                    {
                        body = ReadFileOrNotFound(Path.Combine(cacheRoot, "global.zh.ini"), out code);
                        type = "text/plain; charset=utf-8";
                    }
                    else if (path == "/api/latest-ini-en")
                    {
                        body = ReadFileOrNotFound(Path.Combine(cacheRoot, "global.en.ini"), out code);
                        type = "text/plain; charset=utf-8";
                    }
                    else if (path == "/api/latest-ini-meta")
                    {
                        body = ReadFileOrNotFound(Path.Combine(cacheRoot, "latest.json"), out code);
                        type = "application/json; charset=utf-8";
                    }
                    else if (path == "/api/update-ini")
                    {
                        try { body = Utf8(Json(DownloadLatestIni())); type = "application/json; charset=utf-8"; }
                        catch (Exception ex) { code = 502; body = Utf8(Json(new Dictionary<string, object> { { "error", ex.Message } })); type = "application/json; charset=utf-8"; }
                    }
                    else
                    {
                        code = 404;
                        body = Utf8("Not Found");
                        type = "text/plain; charset=utf-8";
                    }
                    WriteResponse(stream, code, type, body);
                }
                catch (Exception ex)
                {
                    try { WriteResponse(stream, 500, "text/plain; charset=utf-8", Utf8(ex.Message)); } catch { }
                }
            }
        }

        private object DownloadLatestIni()
        {
            ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072;
            Directory.CreateDirectory(cacheRoot);
            byte[] chinese;
            byte[] english;
            using (var client = new TimeoutWebClient()) chinese = client.DownloadData(ChineseSourceUrl);
            using (var client = new TimeoutWebClient()) english = client.DownloadData(EnglishSourceUrl);
            string zhText = new UTF8Encoding(false, true).GetString(chinese);
            string enText = new UTF8Encoding(false, true).GetString(english);
            if (zhText.Length < 100000 || enText.Length < 100000) throw new InvalidDataException("下载的 INI 文件内容异常，旧缓存未覆盖。");
            WriteAtomic(Path.Combine(cacheRoot, "global.zh.ini"), chinese);
            WriteAtomic(Path.Combine(cacheRoot, "global.en.ini"), english);
            var meta = new Dictionary<string, object>
            {
                { "ok", true }, { "chineseBytes", chinese.Length }, { "englishBytes", english.Length },
                { "chineseSha256", Sha256(chinese) }, { "englishSha256", Sha256(english) }, { "updatedAt", DateTime.UtcNow.ToString("o") }
            };
            WriteAtomic(Path.Combine(cacheRoot, "latest.json"), Utf8(Json(meta)));
            return meta;
        }

        private static object ReadJsonIfPresent(string path)
        {
            if (!File.Exists(path)) return null;
            try { return new JavaScriptSerializer { MaxJsonLength = Int32.MaxValue }.DeserializeObject(File.ReadAllText(path, Encoding.UTF8)); }
            catch { return null; }
        }

        private static byte[] ReadFileOrNotFound(string path, out int code)
        {
            if (!File.Exists(path)) { code = 404; return Utf8("本地文件不存在：" + path); }
            code = 200;
            return File.ReadAllBytes(path);
        }

        private static void WriteAtomic(string path, byte[] content)
        {
            string temp = path + ".tmp";
            File.WriteAllBytes(temp, content);
            if (File.Exists(path)) File.Replace(temp, path, null);
            else File.Move(temp, path);
        }

        private static byte[] ReadEmbeddedPage()
        {
            using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("TranslatorPage.html"))
            {
                if (stream == null) return Utf8("翻译器页面资源缺失。");
                using (var memory = new MemoryStream()) { stream.CopyTo(memory); return memory.ToArray(); }
            }
        }

        private static string Json(object value)
        {
            return new JavaScriptSerializer { MaxJsonLength = Int32.MaxValue }.Serialize(value);
        }

        private static string Sha256(byte[] bytes)
        {
            using (var sha = System.Security.Cryptography.SHA256.Create())
            {
                byte[] hash = sha.ComputeHash(bytes);
                var b = new StringBuilder(hash.Length * 2);
                foreach (byte x in hash) b.Append(x.ToString("x2"));
                return b.ToString();
            }
        }

        private static byte[] Utf8(string value) { return new UTF8Encoding(false).GetBytes(value ?? ""); }

        private static void WriteResponse(NetworkStream stream, int code, string contentType, byte[] body)
        {
            string statusText = code == 200 ? "OK" : code == 404 ? "Not Found" : code == 502 ? "Bad Gateway" : "Internal Server Error";
            string header = "HTTP/1.1 " + code + " " + statusText + "\r\n" +
                "Content-Type: " + contentType + "\r\n" +
                "Content-Length: " + body.Length + "\r\n" +
                "Cache-Control: no-store\r\n" +
                "X-Content-Type-Options: nosniff\r\n" +
                "Connection: close\r\n\r\n";
            byte[] bytes = Encoding.ASCII.GetBytes(header);
            stream.Write(bytes, 0, bytes.Length);
            stream.Write(body, 0, body.Length);
        }

        private static string FindProjectRoot(string start)
        {
            DirectoryInfo current = new DirectoryInfo(start);
            while (current != null)
            {
                if (File.Exists(Path.Combine(current.FullName, "脚本", "数据", "游戏术语表.json"))) return current.FullName;
                current = current.Parent;
            }
            return Path.GetFullPath(Path.Combine(start, "..", ".."));
        }

        private static string FindEdge()
        {
            string[] candidates =
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Microsoft", "Edge", "Application", "msedge.exe")
            };
            foreach (string path in candidates) if (File.Exists(path)) return path;
            return null;
        }

        private void StopService(object sender, FormClosingEventArgs e) { StopListener(); }

        private void StopListener()
        {
            running = false;
            try { if (listener != null) listener.Stop(); } catch { }
        }
    }

    internal sealed class TimeoutWebClient : WebClient
    {
        protected override WebRequest GetWebRequest(Uri address)
        {
            WebRequest request = base.GetWebRequest(address);
            request.Timeout = 120000;
            HttpWebRequest http = request as HttpWebRequest;
            if (http != null) { http.ReadWriteTimeout = 120000; http.UserAgent = "995911-Local-Translator/1.0"; }
            return request;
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
