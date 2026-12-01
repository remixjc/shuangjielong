# 霓虹破阵 · Neon Breaker

[在线游玩](https://remixjc.github.io/shuangjielong/)

一款原创 3D 横版街机清关游戏。穿过雨夜码头的三个战斗区域，击败码头监工。前两个区域清除后会恢复生命值。角色采用有骨骼、蒙皮和纹理的写实 3D 模型。轻击可接直拳、勾拳和回旋踢，重击为独立的蓄力砸拳。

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

场景由 Three.js 生成。主角、三类敌人与 Boss 共用 Blender 骨架，各有独立的脸部、发型、服装与护甲网格。音效由 Web Audio 合成。支持 WebGL 2 的现代浏览器可直接运行。页面使用 SIL Open Font License 授权的 Barlow Condensed 字体。

视觉、控制和响应式布局见[设计规范](docs/design-spec.md)。推送到 `main` 后，GitHub Actions 构建并发布到 GitHub Pages。

## 编辑角色

[Blender 源文件](art/hero.blend)包含五名角色的蒙皮网格、贴图、共用骨架和主角动作。文件默认显示主角的护手姿势。可在大纲视图中切换 `Ember Scout`、`Jade Duelist`、`Foundry Sentinel` 和 `Dusk Regent` 集合。手动导出时，先清除预览用的活动动作，再以 glTF 2.0 的 NLA Tracks 模式导出整个场景，启用 Custom Properties 以保留角色标记。[主角渲染](art/hero-preview.webp) · [敌人与 Boss 渲染](art/rivals-preview.webp)

从源网格重新生成时，准备 Blender 5.2 和 glTF Transform CLI，然后运行：

```sh
hero_tmp="$(mktemp -d)"
hero_source="https://raw.githubusercontent.com/kblood/CharacterCreator/852e48f316b90a0937234886630e4fb4cdfd1f78/output"
for asset in base_body clothing_jeans clothing_boots; do
  curl -fsSL "$hero_source/$asset.glb" -o "$hero_tmp/$asset.glb"
done
node scripts/hero-source.mjs "$hero_tmp/motion.json"
blender -b --python-exit-code 1 --python scripts/build-hero.py -- "$hero_tmp/motion.json" art/hero.blend "$hero_tmp/raw.glb" "$hero_tmp"
gltf-transform resample "$hero_tmp/raw.glb" "$hero_tmp/clips.glb"
gltf-transform resize "$hero_tmp/clips.glb" "$hero_tmp/resized.glb" --width 1024 --height 1024
gltf-transform webp "$hero_tmp/resized.glb" "$hero_tmp/textures.glb" --quality 86
gltf-transform meshopt "$hero_tmp/textures.glb" src/assets/hero.glb --level medium
```

主角的基础人体、长裤和靴子来自 CC0 资产。来源与许可记录见[角色资产许可](public/licenses/character-assets.txt)。
