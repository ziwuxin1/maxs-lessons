# 课录 · 麦壳思教学工作台

供教师在 [麦壳思教务系统](https://maxsacademyportal.com/#/my) 使用的 Tampermonkey 脚本。当前版本为 **2.3.0**。

## 安装或更新

1. 在已安装 Tampermonkey 的浏览器里，下载并打开 [安装助手.html](outputs/安装助手.html)，点击「复制完整脚本」。
2. 进入 Tampermonkey 管理面板。首次使用时新建脚本，更新时打开已有的「课录 · 麦壳思教学工作台」。
3. 全选编辑器中的代码，粘贴并保存。先处理未保存的表单，再刷新教务页面。

也可以直接使用 [Maxs-Lessons.user.js](outputs/Maxs-Lessons.user.js)。安装助手已内嵌同一份脚本。更新需手动进行。

## 使用要点

- **时区**　点击页头或上课时间旁的「北京时间」「洛杉矶时间」切换显示。默认北京时间，按教师记住偏好。切换保留同一时刻，自动换算跨日和夏令时。教务表单改时间后先点「应用时间」，核对后再保存。打卡图、CSV 和提交核对使用北京时间。
- **课堂反馈**　用中文、全拼或拼音首字母查找学生。上课内容与作业可手动选择 UE5 场景常用句，填入后可继续编辑。上课明细里的复制按钮将打卡图写入剪贴板。
- **草稿与提交**　可从日历建稿、试填、移入回收站或恢复。批量提交前逐条核对，确认一次后按时间顺序处理。遇到结果不确定的记录，先在教务系统核实。
- **日历和隐私**　Google 日历只读同步，也支持导入 ICS。订阅地址和本机数据按教师保存在浏览器中。请勿提交日历私链、学生资料、草稿备份、教务导出或浏览器登录信息。

## 构建与测试

在仓库根目录使用 Node.js 24 和 pnpm 11。仅构建安装包时可以直接运行 `node work/build.cjs`，无需安装测试依赖。

```sh
pnpm install --frozen-lockfile
pnpm test
```

`pnpm test` 会先生成 `outputs/` 中的两个文件，再用模拟数据和本地表单运行测试。测试无需教务账号。可选的 `pnpm run setup` 会在本机回环地址临时提供安装页面。

## 源码

- [构建入口](work/build.cjs) 定义模块顺序与产物，由 [脚本元数据](work/meta.txt) 声明适用站点和权限。
- [教务表单](work/portal.js)、[草稿](work/drafts.js)、[任务队列](work/tasks.js) 处理填写和核对。
- [时区换算](work/zoned-clock.js)、[日期控件](work/lesson-time.js)、[课程常用句](work/lesson-phrases.js) 和 [反馈卡片](work/card.js) 可独立维护。
- [拼音数据](work/pinyin-data.js) 源自 [pinyin-pro 3.29.5](https://github.com/zh-lx/pinyin-pro)，文件头和构建产物保留原作者的 MIT 许可声明。
