# 交付 B 第一阶段 · 上游移植验收

**建议进入家长代码审查，暂不发布。** 本轮从 WordLoop ed6d238d904ea6d910e68f1d47fbc9c657f4ab91 独立分支 feature/liduo-nce-stage1 开始。产品版本沿用 0.5.13.9，未升级正式版本。

## 来源与改动

唯一上游为 [LiDuoMiao/new-concept-english](https://github.com/LiDuoMiao/new-concept-english/tree/636fad31678924a7ffea655c1ec11acf9b4d3c65)。nce/ 保留原页面、ReadingSystem、样式、LICENSE、图标、四册目录配置、笔记索引及第一册问答索引。主页面以对话框和同源 iframe 打开，返回时释放页面。service-worker.js 排除 nce/ 导航，避免覆盖首页缓存。

PDF 和逐课笔记从该提交的 raw.githubusercontent.com 加载。沿用上游 PDF.js CDN、nce.mleo.site 的 book.json、MP3 及双语字幕、第一册独立问答源。仓库内另一版英文字幕不混用。未再上传 PDF、音轨或逐课笔记。上游 README 的内容权属说明与 MIT 代码许可分开看待，资源长期稳定性与授权均 PENDING。

适配包括窄屏教材入口、桌面词典弹窗样式、百分秒与毫秒解析、单句停止、按册课记录播放位置、中文释义优先取课程笔记或宿主词典。可选 window.nceTranslateUrl 接受 LibreTranslate 接口，未配置时不调用原局域网服务，英文定义和例句的逐条机器翻译 PENDING。原 HTML 页脚作者、反馈和源码链接保留。修正交付 A 的一处描述，原脚本有支持弹窗初始化但原 HTML 缺少对应按钮及弹窗。

## 实测记录

Windows Chromium，空白临时浏览器上下文，本机 HTTP 服务，禁止 Supabase 请求并关闭 Service Worker。使用外部实际教材资源。分次运行分别验证交互与连续播放。

| 项目 | 结果 | 观察与边界 |
|---|---|---|
| 首页进入与退出、四册切换 | PASS | 第二册默认启动，第三、四、一、二册切换成功。第一至四册单元为 72、96、60、48。第一册成对编课 |
| 第一册问答 | PASS / PENDING | 切换到 NCE1002 并切回对话。未听完问答音轨 |
| 第二册第一课连续播放 | PASS | 切到连续模式及 2 倍速，收到 ended，currentTime 和 duration 同为 78.550208 秒 |
| 逐句跳转与停止 | PASS | 18 个时间点全部点按，首末 9.77 和 69 秒，跳转偏差小于 0.5 秒。第三句高亮及停止与下一时间点差小于 0.15 秒 |
| 语音与逐句文本一致性 | PENDING | 上述时间值仅验证控制逻辑，未逐句人工听辨或核对全部译文 |
| 六档速度、三态译文、深色模式 | PASS | 检查 playbackRate、切换按钮及主题类 |
| 教材及笔记 | PASS | 第二册 PDF 前十页生成 canvas，输入 11 后生成第十一页。词汇、短语、语法、句型卡分别为 15、10、3、4。未逐页核对扫描内容 |
| 点词 | PASS | 笔记 theatre 返回中英文释义，显示发音按钮。英美发音听感、语音回退 PENDING |
| 窄屏 | PASS | Chromium 768×1024 可进入笔记并返回。iPad Safari 真机、后台恢复、触摸拖动与内存 PENDING |
| 其他回归 | PENDING | 播放位置跨重启、离线缓存升级、全部键盘操作、其他课资源及 Lesson 2/3 逐课验证尚未执行 |
| 数据安全 | 范围检查通过 | 没有使用正式档案，未接入收录、Review/Test 或修改 pet-sync。PET 数据端到端回归与云端测试留待第二阶段 |

一次复测因第十页 canvas 在 35 秒内未可见而失败。切换笔记时 PDF 容器可能为零宽，已补父容器宽度回退，并将联网渲染等待上限调至 90 秒。最终全套交互复测通过，未单独排除网络波动。

切换课本和 seek 时浏览器取消了部分媒体请求，记录为 ERR_ABORTED。连续播放独立验证到结束。联网失败会影响外部资源。本轮没有部署。

## 复测

在安装 Playwright 和 Chromium 的隔离环境，从仓库根目录运行下列命令。HTTP 服务单独开一个终端。

```sh
python -m http.server 8792 --bind 127.0.0.1
node tests/nce_stage1.cjs
node tests/nce_stage1.cjs --full
```

家长检查可从首页进入新概念英语，点读第二册第一课、切换课本与笔记、查词并返回。下一阶段的词汇收录、来源关联、课程完成标记及云端学习闭环均等待审查。
