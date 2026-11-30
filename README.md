# 霓虹破阵 · Neon Breaker

[在线游玩](https://remixjc.github.io/shuangjielong/)

一款原创 3D 横版街机清关游戏。穿过雨夜码头的三个战斗区域，击败码头监工。前两个区域清除后会恢复生命值。角色采用动漫风格 3D 建模。轻击可接直拳、勾拳和回旋踢，重击为独立的蓄力砸拳。

| 操作 | 键盘 |
| --- | --- |
| 移动 | WASD 或方向键 |
| 三段轻击 | 连按 J |
| 重击 | K |
| 闪避 | 空格 |
| 暂停 / 继续 | Esc |

手机和触控平板可使用左侧方向盘与右侧的轻击、重击和闪避按钮。连续轻点轻击可接续三段攻击。画面右上角可以暂停，顶部工具栏提供声音与全屏开关。

## 本地运行

需要 Node.js 24。

```sh
npm ci
npm run dev
```

`npm run build` 生成静态产物 `dist/`，`npm run preview` 在本地预览构建结果。

场景与骨骼式角色由 Three.js 几何体生成，音效由 Web Audio 合成。支持 WebGL 2 的现代浏览器可直接运行。页面使用 SIL Open Font License 授权的 Barlow Condensed 字体。

视觉、控制和响应式布局见[设计规范](docs/design-spec.md)。推送到 `main` 后，GitHub Actions 构建并发布到 GitHub Pages。
