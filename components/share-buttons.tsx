"use client"

import { useEffect, useState } from "react"

const copy = {
  ja: {
    group: "この記事をシェア",
    x: "Xでシェア",
    line: "LINEで送る",
    facebook: "Facebookでシェア",
    copyLink: "リンクをコピー",
    copied: "コピーしました",
  },
  en: {
    group: "Share this article",
    x: "Share on X",
    line: "Share on LINE",
    facebook: "Share on Facebook",
    copyLink: "Copy link",
    copied: "Copied",
  },
  zh: {
    group: "分享本文",
    x: "分享到 X",
    line: "分享到 LINE",
    facebook: "分享到 Facebook",
    copyLink: "复制链接",
    copied: "已复制",
  },
}

declare global {
  interface Window {
    /** Google Analytics。本番のみ読み込まれ、広告ブロッカー等で未定義になりうる */
    gtag?: (...args: unknown[]) => void
  }
}

type Props = {
  slug: string
  url: string
  title: string
  lang?: keyof typeof copy
  /** 見出しテキストを表示する。false の場合は読み上げ用ラベルのみ */
  showLabel?: boolean
}

export const ShareButtons = ({
  slug,
  url,
  title,
  lang = "ja",
  showLabel = false,
}: Props) => {
  const t = copy[lang]
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  // GA4 の推奨イベント share
  const trackShare = (method: string) => {
    window.gtag?.("event", "share", {
      method,
      content_type: "article",
      item_id: slug,
    })
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      // クリップボードが使えない環境では手動コピー用にURLを表示する
      window.prompt(t.copyLink, url)
      return
    }
    setCopied(true)
    trackShare("copy_link")
  }

  const encodedUrl = encodeURIComponent(url)
  const links = [
    {
      id: "x",
      label: t.x,
      href: `https://x.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodedUrl}`,
      icon: (
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"
          />
        </svg>
      ),
    },
    {
      id: "line",
      label: t.line,
      href: `https://social-plugins.line.me/lineit/share?url=${encodedUrl}`,
      icon: <span aria-hidden="true">LINE</span>,
    },
    {
      id: "facebook",
      label: t.facebook,
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M14 8.5V6.8c0-.8.5-1 .9-1H17V2.1L14.1 2C10.9 2 10 4.4 10 6v2.5H7.5v3.8H10V22h4v-9.7h2.7l.5-3.8Z"
          />
        </svg>
      ),
    },
  ]

  return (
    <div className="share-buttons" role="group" aria-label={t.group}>
      {showLabel && (
        <span className="share-buttons__label" aria-hidden="true">
          {t.group}
        </span>
      )}
      {links.map((link) => (
        <a
          key={link.id}
          href={link.href}
          className={`share-buttons__item share-buttons__item--${link.id}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={link.label}
          title={link.label}
          onClick={() => trackShare(link.id)}
        >
          {link.icon}
        </a>
      ))}
      <button
        type="button"
        className="share-buttons__item share-buttons__item--copy"
        onClick={copyLink}
        aria-label={t.copyLink}
        title={t.copyLink}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {copied ? (
            <path d="M20 6 9 17l-5-5" />
          ) : (
            <>
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </>
          )}
        </svg>
      </button>
      <span className="share-buttons__status" role="status">
        {copied ? t.copied : ""}
      </span>
    </div>
  )
}
