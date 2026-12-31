import type { ReactNode } from "react"
import type { SpotFacilities, SpotMenu, SpotMenuItem } from "lib/spots"

const headingStyle = {
  fontSize: "1rem",
  fontWeight: "bold",
  color: "#b94a3a",
  margin: "1.5rem 0 .75rem",
}

const sourceStyle = {
  fontSize: ".75rem",
  color: "#8a6f63",
  margin: ".5rem 0 0",
}

const taxNotes = {
  included: "価格は税込。",
  excluded: "価格は税別。",
}

const slashDate = (iso: string) => iso.replaceAll("-", "/")

const formatPrice = ({ price, priceFrom }: SpotMenuItem) =>
  price == null
    ? undefined
    : `${price.toLocaleString("ja-JP")}円${priceFrom ? "〜" : ""}`

const SourceNote = ({
  source,
  children,
}: {
  source: { sourceLabel: string; sourceUrl: string; checkedAt: string }
  children?: ReactNode
}) => (
  <p style={sourceStyle}>
    {children}
    出典:&nbsp;
    <a
      href={source.sourceUrl}
      rel="noopener noreferrer"
      target="_blank"
      style={{ color: "#b94a3a" }}
    >
      {source.sourceLabel}
    </a>
    （{slashDate(source.checkedAt)}確認）
  </p>
)

export const SpotMenuBlock = ({
  spotName,
  menu,
}: {
  spotName: string
  menu: SpotMenu
}) => {
  const hasPrice = menu.items.some((item) => item.price != null)
  return (
    <section aria-labelledby="spot-menu-title">
      <h2 id="spot-menu-title" style={headingStyle}>
        {spotName}のおすすめメニュー
      </h2>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {menu.items.map((item) => (
          <li
            key={item.name}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: "1rem",
              padding: ".6rem 0",
              borderBottom: "1px solid rgba(96, 120, 111, 0.14)",
              fontSize: ".9375rem",
              color: "#24312f",
            }}
          >
            <span>
              {item.name}
              {item.note && (
                <span
                  style={{
                    display: "block",
                    fontSize: ".8125rem",
                    color: "#8a6f63",
                  }}
                >
                  {item.note}
                </span>
              )}
            </span>
            {item.price != null && (
              <span style={{ whiteSpace: "nowrap" }}>{formatPrice(item)}</span>
            )}
          </li>
        ))}
      </ul>
      <SourceNote source={menu}>
        {hasPrice &&
          (menu.tax
            ? taxNotes[menu.tax]
            : "税込・税別の区分は出典をご確認ください。")}
        内容・価格は変更される場合があります。
        {menu.sourceUpdated &&
          `メニュー情報は${slashDate(menu.sourceUpdated)}更新。`}
      </SourceNote>
    </section>
  )
}

export const SpotFacilitiesBlock = ({
  facilities,
}: {
  facilities: SpotFacilities
}) => {
  const { budget, seats, smoking, privateRoom, payment, kids, wifi } =
    facilities
  const rows: [string, string | undefined][] = [
    ["予算（昼）", budget?.lunch],
    ["予算（夜）", budget?.dinner],
    ["席数", seats == null ? undefined : `${seats}席`],
    ["個室", privateRoom == null ? undefined : privateRoom ? "あり" : "なし"],
    ["禁煙・喫煙", smoking],
    ["支払い方法", payment?.join("・")],
    ["子ども連れ", kids == null ? undefined : kids ? "可" : "不可"],
    ["Wi-Fi", wifi == null ? undefined : wifi ? "あり" : "なし"],
  ]
  return (
    <section aria-labelledby="spot-facilities-title">
      <h2 id="spot-facilities-title" style={headingStyle}>
        予算・席・設備
      </h2>
      <dl
        style={{
          margin: 0,
          display: "grid",
          gridTemplateColumns: "auto 1fr",
          gap: ".35rem 1rem",
          fontSize: ".875rem",
        }}
      >
        {rows.map(
          ([label, value]) =>
            value && (
              <div key={label} style={{ display: "contents" }}>
                <dt style={{ color: "#8a6f63" }}>{label}</dt>
                <dd style={{ color: "#24312f", margin: 0 }}>{value}</dd>
              </div>
            )
        )}
      </dl>
      <SourceNote source={facilities} />
    </section>
  )
}
