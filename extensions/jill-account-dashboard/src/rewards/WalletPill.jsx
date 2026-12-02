export default function WalletPill({children,tone='neutral',icon}){
  return <s-box background="subdued" borderRadius="max" padding="small-100 small-200">
    <s-stack direction="inline" gap="small-100" alignItems="center">
      {icon&&<s-icon type={icon} tone={tone}/>}
      <s-text type="strong" tone={tone}>{children}</s-text>
    </s-stack>
  </s-box>;
}
