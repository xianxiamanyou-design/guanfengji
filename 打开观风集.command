#!/bin/zsh
# 双击此文件：启动观风集本地预览并打开浏览器。请勿移出项目文件夹。

cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"

PORT=4321
URL="http://localhost:$PORT/"
LOG=".cache/preview.log"
mkdir -p .cache

if ! command -v npm >/dev/null 2>&1; then
  echo "找不到 npm，无法启动。请让助手检查 Node 是否安装。"
  [ -t 0 ] && read "?按回车关闭窗口"
  exit 1
fi

running() {
  curl -s --max-time 2 "$URL" | grep -q "观风集"
}

if running; then
  open "$URL"
  echo "观风集已经在运行，已为你打开：$URL"
  echo "这个窗口可以直接关掉。"
  exit 0
fi

echo "正在准备观风集……"
if [ ! -f dist/index.html ] || [ -n "$(find src content data public scripts package.json astro.config.mjs -newer dist/index.html 2>/dev/null | head -n 1)" ]; then
  echo "正在更新页面（约几秒）……"
  if ! npm run build > .cache/build.log 2>&1; then
    echo "页面更新失败。请把下面几行发给助手："
    tail -15 .cache/build.log
    [ -t 0 ] && read "?按回车关闭窗口"
    exit 1
  fi
fi

nohup npm run preview -- --port "$PORT" > "$LOG" 2>&1 &

for i in {1..40}; do
  if running; then
    open "$URL"
    echo "已打开：$URL"
    echo "这个窗口可以关掉，网页还能继续用。"
    echo "关机后想再看，再次双击本文件即可。"
    exit 0
  fi
  sleep 0.5
done

echo "启动没有成功。请把下面几行发给助手："
tail -15 "$LOG"
[ -t 0 ] && read "?按回车关闭窗口"
exit 1
