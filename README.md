# 小姐牌

一个可以在群聊、局域网聚会中运行的多人互动扑克牌游戏。

## 重构说明

本次重构保持**玩法逻辑、Socket 事件与数据格式、提示文案和默认参数**不变，仅调整代码结构与界面：

- 服务端：`server.js` 只负责启动，玩法拆到 `src/game/`（牌组、规则、房间、房间表），Socket 事件统一由 `src/net/` 适配。
- 前端：`public/js/` 使用原生 ES Modules，状态、动作与各区块视图分离；`public/styles/` 按令牌、布局、组件、牌面、动效拆分。
- 界面：重做为“深夜牌桌”风格（墨绿毡面、象牙白牌、暖金与酒红点缀），移动端优先；所有 `prompt()` 换成页面内弹窗。
- 测试：`tests/unit/` 覆盖牌组、规则与房间状态机；`tests/socket-contract.test.mjs` 用真实 Socket.IO 客户端锁定原有玩法契约。

## 功能特点

- 支持多副标准扑克牌（54 张/副，1–3 副）
- 多人实时互动（建房、加入、准备、发牌）
- 完整的牌面规则实现
- 房主控制系统（选牌数、开始、逐张发牌、转让房主、下一轮）
- 管理员权限（可指定下一张牌）
- 移动端友好的响应式界面

## 安装和运行

1. 安装依赖（Node.js 18+）：

```bash
npm install
```

2. 启动服务器：

```bash
npm start
```

3. 在浏览器中访问 `http://localhost:3000`

局域网聚会可直接运行 `启动游戏.bat`（或 `start-lan.ps1`），同一 Wi-Fi 下的手机和电脑用启动时打印的地址访问。停止服务运行 `停止游戏.bat`（或 `stop-lan.ps1`）。

### 开发与测试

```bash
npm run dev   # nodemon 热重启
npm test      # node --test：单元测试 + Socket 契约测试
```

## 使用说明

1. **创建/加入房间**：
   - 输入用户名
   - 点击“创建房间”或“加入房间”
   - 加入房间需要输入 4 位房间码

2. **准备游戏**：
   - 所有玩家点击“准备”按钮
   - 房主选择使用几副牌
   - 房主点击“开始发牌”

3. **游戏进行**：
   - 房主按顺序给每个玩家发牌
   - 抽到特定牌（2、9、J、Q、K）会在 2 秒后自动使用
   - 其他牌可以保留，在适当时机点击使用

4. **管理员功能**：
   - 任意玩家可以登录管理员（密码：`admin123`，与原项目一致）
   - 管理员可以指定下一张要发的牌
   - 退出管理员后恢复系统随机发牌

## 牌的功能

- **A**：命令牌 - 指定任意一人（除小姐外）代替自己喝酒
- **2**：陪酒员/小姐 - 成为陪酒员，直到下一个人抽到 2
- **3**：逛三园 - 开始“逛三园”游戏
- **4**：照相机 - 随时喊“照相机！”，所有人保持静止
- **5**：免死金牌 - 豁免一切惩罚（仅一次）
- **6**：摸鼻子 - 随时摸鼻子，最后一个发现的人喝酒
- **7**：逢 7 过 - 开始“逢 7 过”数字游戏
- **8**：厕所牌 - 只有抽到 8 的人才能去洗手间
- **9**：自罚牌 - 自己喝一杯
- **10**：我是神经病 - 说“我是神经病”，第一个和你说话的人自罚
- **J**：左边喝 - 左边的人喝一杯
- **Q**：右边喝 - 右边的人喝一杯
- **K**：国王牌 - 第一个 K 自罚，然后指定下一个 K 喝的杯数（≤3）

## 项目结构

```
server.js                  启动入口（读取 PORT，创建并监听服务）
src/
  config.js                默认端口、管理员密码、自动用牌延迟等
  app.js                   createGameServer：express + socket.io 组装
  game/
    cards.js               54 张牌、洗牌、多副牌、查牌
    rules.js               牌面文案、自动用牌集合、邻座、杯数规范
    room.js                Room 领域模型（不依赖 socket.io）
    room-store.js          4 位房间码与房间表
  net/
    room-handlers.js       Socket.IO 事件注册与广播（保持旧事件顺序）
public/
  index.html
  styles/                  tokens / base / layout / components / cards / motion
  js/
    main.js                入口与事件装配
    socket.js · state.js · actions.js · dom.js
    views/                 login / lobby / players / deck / hand / log / admin / dialogs / card-anim
tests/
  unit/                    cards / rules / room 单元测试
  socket-contract.test.mjs 真实 Socket.IO 黑盒契约测试
  helpers/server.mjs       启动真实服务与测试客户端辅助
```

## 素材来源

大小王牌面的复古弄臣插画来自 [AustinGabriel/Public-Domain-and-CC0-Playing-Cards](https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards)（CC0 1.0），经裁切与重新着色后存放在 `public/assets/jokers/`；详细说明见 [public/assets/jokers/CREDITS.md](public/assets/jokers/CREDITS.md)。

## 技术栈

- Node.js + Express
- Socket.IO（WebSocket 实时通信）
- 原生 HTML/CSS/JavaScript（ES Modules，无构建步骤）
- `node --test` + `socket.io-client`（仅测试用）

## 部署

可以将此应用部署到支持 Node.js 的云服务平台（如 Railway、Render 等），将入口设为 `npm start`，然后将生成的链接分享到群聊中。
