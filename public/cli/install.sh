#!/bin/sh
# lowb 安装器：下载单文件 CLI（lowb.mjs）、校验 sha256、装到 ~/.local/bin/lowb，并可选自动接入 AI Agent。
# 用法：
#   curl -fsSL https://lowb.cc/cli/install.sh | sh
#   curl -fsSL https://lowb.cc/cli/install.sh | sh -s -- --agent claude
#   curl -fsSL https://lowb.cc/cli/install.sh | sh -s -- --agent claude --base https://lowb.cc
#   curl -fsSL https://lowb.cc/cli/install.sh | sh -s -- --agent codex --key lowb_live_...
set -eu

DEFAULT_BASE="https://lowb.cc"
BASE="${LOWB_BASE:-$DEFAULT_BASE}"
BASE_EXPLICIT=0
AGENT=""
KEY=""
BIN_DIR="${LOWB_BIN_DIR:-$HOME/.local/bin}"

usage() {
    cat <<'EOF'
lowb 安装器 — Lowb.cc 行情与采购比价 CLI

用法：
  curl -fsSL https://lowb.cc/cli/install.sh | sh -s -- [选项]

选项：
  --agent <target>      装完自动写入 Skill 与指令（claude | codex | opencode | cursor | all，支持逗号分隔）
  --base <url>          指定站点地址，默认 https://lowb.cc
  --key <key|->         可选 API Key（当前公开查询免 Key；- 表示从 stdin 读入）
  --bin-dir <dir>       CLI 安装目录，默认 ~/.local/bin
  -h, --help            显示帮助信息
EOF
}

while [ $# -gt 0 ]; do
    case "$1" in
        --agent)
            [ $# -ge 2 ] || { echo "缺少 --agent 的值" >&2; exit 2; }
            AGENT="$2"; shift 2 ;;
        --agent=*)
            AGENT="${1#--agent=}"; shift 1 ;;
        --key)
            [ $# -ge 2 ] || { echo "缺少 --key 的值" >&2; exit 2; }
            KEY="$2"; shift 2 ;;
        --key=*)
            KEY="${1#--key=}"; shift 1 ;;
        --base|--base-url)
            [ $# -ge 2 ] || { echo "缺少 --base 的值" >&2; exit 2; }
            BASE="$2"; BASE_EXPLICIT=1; shift 2 ;;
        --base=*)
            BASE="${1#--base=}"; BASE_EXPLICIT=1; shift 1 ;;
        --base-url=*)
            BASE="${1#--base-url=}"; BASE_EXPLICIT=1; shift 1 ;;
        --bin-dir)
            [ $# -ge 2 ] || { echo "缺少 --bin-dir 的值" >&2; exit 2; }
            BIN_DIR="$2"; shift 2 ;;
        --bin-dir=*)
            BIN_DIR="${1#--bin-dir=}"; shift 1 ;;
        -h|--help)
            usage; exit 0 ;;
        *)
            echo "未知参数：$1" >&2; usage >&2; exit 2 ;;
    esac
done

BASE="${BASE%/}"

if ! command -v curl >/dev/null 2>&1; then
    echo "错误：需要 curl 才能下载 lowb CLI" >&2
    exit 1
fi

RUNTIME=""
if command -v node >/dev/null 2>&1; then
    if node -e 'process.exit(Number((process.versions.node || "0").split(".")[0]) >= 18 ? 0 : 1)' >/dev/null 2>&1; then
        RUNTIME="node"
    fi
fi
if [ -z "$RUNTIME" ] && command -v bun >/dev/null 2>&1; then
    RUNTIME="bun"
fi
if [ -z "$RUNTIME" ]; then
    echo "错误：需要 Node.js >= 18 或 Bun 运行时（Windows 请使用 WSL）" >&2
    exit 1
fi

TMP="$(mktemp -d 2>/dev/null || mktemp -d -t lowb)"
trap 'rm -rf "$TMP"' EXIT INT TERM

echo "→ 下载 lowb CLI ($BASE/cli/lowb.mjs) ..."
if ! curl -fsSL "$BASE/cli/lowb.mjs" -o "$TMP/lowb.mjs"; then
    echo "下载失败：$BASE/cli/lowb.mjs" >&2
    exit 1
fi
if ! curl -fsSL "$BASE/cli/lowb.mjs.sha256" -o "$TMP/lowb.mjs.sha256"; then
    echo "下载校验和失败：$BASE/cli/lowb.mjs.sha256" >&2
    exit 1
fi

echo "→ 校验 sha256 ..."
(
    cd "$TMP"
    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum -c lowb.mjs.sha256 >/dev/null 2>&1
    elif command -v shasum >/dev/null 2>&1; then
        shasum -a 256 -c lowb.mjs.sha256 >/dev/null 2>&1
    else
        echo "缺少 sha256sum / shasum，无法校验文件完整性" >&2
        exit 1
    fi
) || { echo "✗ sha256 校验失败，已中止安装" >&2; exit 1; }

TARGET_SRC="$TMP/lowb.mjs"
if [ "$RUNTIME" = "bun" ]; then
    sed '1s|^#!/usr/bin/env node$|#!/usr/bin/env bun|' "$TMP/lowb.mjs" > "$TMP/lowb.bun.mjs"
    TARGET_SRC="$TMP/lowb.bun.mjs"
fi

mkdir -p "$BIN_DIR"
if ! install -m 755 "$TARGET_SRC" "$BIN_DIR/lowb"; then
    echo "✗ 安装失败：$BIN_DIR/lowb" >&2
    exit 1
fi
echo "✓ 已安装到 $BIN_DIR/lowb（运行时：$RUNTIME）"

case ":$PATH:" in
    *":$BIN_DIR:"*) ;;
    *)
        echo "提示：$BIN_DIR 尚未加入 PATH，当前终端可先执行："
        echo "  export PATH=\"$BIN_DIR:\$PATH\""
        ;;
esac

if [ -n "$KEY" ]; then
    echo "→ 保存 API Key 并校验连通性 ..."
    if [ "$KEY" = "-" ]; then
        if ! "$BIN_DIR/lowb" --base "$BASE" login --key - >/dev/null; then
            echo "✗ Key 校验失败，未写入配置" >&2
            exit 1
        fi
    else
        if ! printf '%s' "$KEY" | "$BIN_DIR/lowb" --base "$BASE" login --key - >/dev/null; then
            echo "✗ Key 校验失败，未写入配置" >&2
            exit 1
        fi
    fi
    echo "✓ 已安全写入本地配置（权限 0600）"
elif [ "$BASE_EXPLICIT" -eq 1 ] && [ "$BASE" != "$DEFAULT_BASE" ]; then
    "$BIN_DIR/lowb" config set --base-url "$BASE" >/dev/null || {
        echo "✗ 写入自定义站点配置失败" >&2
        exit 1
    }
    echo "✓ 已将默认站点设为 $BASE"
fi

if [ -n "$AGENT" ]; then
    OLD_IFS="$IFS"
    IFS=','
    for raw_target in $AGENT; do
        target="$(printf '%s' "$raw_target" | tr -d '[:space:]')"
        [ -n "$target" ] || continue
        echo "→ 接入 Agent：$target ..."
        if ! "$BIN_DIR/lowb" setup "$target" >/dev/null; then
            IFS="$OLD_IFS"
            echo "✗ 接入 Agent 失败：$target" >&2
            exit 1
        fi
        echo "✓ 已写入 $target 的采购 Skill 与指令"
    done
    IFS="$OLD_IFS"
fi

echo
echo "安装完成。下一步："
if [ -z "$AGENT" ]; then
    echo "  lowb setup claude                  # 自动接入 Claude Code（或 codex / opencode / cursor / all）"
fi
echo "  lowb overview                      # 查看市场盘面总览"
echo "  lowb products search --q \"chatgpt plus\" --warranty --stock in_stock --format md"
if [ -n "$KEY" ] && [ "$KEY" != "-" ]; then
    echo
    echo "安全提醒：带 --key 的命令会进入 shell 历史，公用设备请在安装后清理历史或轮换 Key。"
fi
