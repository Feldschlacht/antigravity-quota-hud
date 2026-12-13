# Antigravity Quota HUD

[English](docs/README_EN.md)

Antigravity 2.xの左サイドバー下部(設定ボタンの上)に、各モデルのクォータ残量とリセット日時を常時表示するModです。
クォータ残量とリセット日時の確認をより手軽に行いたいと思い作成しました。

- ダウンロード: [antigravity-quota-hud-main.zip](https://github.com/Feldschlacht/antigravity-quota-hud/archive/refs/heads/main.zip)

| 通常表示 | 折り畳み時 |
| :---: | :---: |
| ![通常表示](docs/images/preview.png) | ![折り畳み時](docs/images/collapsed.png) |

## 仕様
- **残量ゲージと時間マーカー**:
  - 週制限は7日間に合わせて7分割してあります。リセット予定日までの使用ペースの参考にできます。
  - リセットまでの経過時間割合の位置に、白い縦マーカーを表示します(ただし残量100%時は非表示)。
- **残量・リセット日時表記**:
  - 残量に端数がある場合は小数第1位まで表示します(整数の場合は`.0`省略)。
  - リセット予定日時までの残り時間と、リセット日時を併記します。
- **自動更新と手動更新**:
  - 応答完了検知の3秒後・7秒後と、2分ごとに自動更新を行います。
  - HUDをクリックすることで手動更新もできます。
  - 残り時間のカウントダウンは通信なしで1分ごとに再描画します。
- **折り畳み機能**:
  - 右上のシェブロン(`^`)を押すとコンパクト表示に折り畳めます。開閉状態は記憶されます。
- **多言語対応**:
  - Antigravityの表示言語に合わせて日本語/英語を自動で切り替えます。

## 使い方
- **インストール**: ZIPを展開し、`install.bat`を実行してAntigravityを再起動します。
- **アンインストール**: `uninstall.bat`を実行します。
- Node.jsが未導入の環境でも、インストール済みの`Antigravity.exe`をランタイムとして自動利用するため追加導入は不要です。

## 注意事項
- 公式アップデートが適用されると`app.asar`が上書きされ、Modが外れます。その際は再度`install.bat`を実行してください。
- 公式アップデート後のMod再適用を自動化したい場合は、兄弟プロジェクトの[antigravity-mod-watcher](https://github.com/Feldschlacht/antigravity-mod-watcher)を利用する、もしくはAntigravity自身にタスク作成を相談して環境に合わせた常駐監視を組むことをおすすめします。
- Antigravity日本語化Mod(`antigravity-ja`)やコンテキストHUD([antigravity-context-hud](https://github.com/Feldschlacht/antigravity-context-hud))との共存に対応しています。
  - Modウォッチャーを使わず個別に導入する場合もそのまま併用できます。
  - ただし日本語化Modと併用する場合は、日本語化Modよりも後に本Modを導入することを推奨します(日本語化Mod側は、本Modとの共存を想定していないため)。

## 謝辞
Electronの`app.asar`への安全なパッチ手法について、kimura様によるAntigravity日本語化Modの解説記事から知見をいただきました。感謝申し上げます。
- 参考: https://note.com/cozy_auklet6005/n/n31d619524bcc
