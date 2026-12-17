import { Heading, Section, Text } from "@react-email/components";
import { BrandLayout, EMAIL_COLORS } from "@/features/notifications/server";

export interface CandidateEmailProps {
  preview: string;
  name: string;
  paragraphs: string[];
  details: { label: string; value: string }[];
  closing: string[];
  siteUrl: string;
  legalName: string;
  address: string;
}

const paragraph = { fontSize: "15px", lineHeight: "24px", margin: "0 0 16px" } as const;

export function CandidateEmail(props: CandidateEmailProps) {
  return (
    <BrandLayout
      preview={props.preview}
      siteUrl={props.siteUrl}
      legalName={props.legalName}
      address={props.address}
    >
      <Heading as="h1" style={{ fontSize: "22px", lineHeight: "30px", margin: "0 0 16px" }}>
        Halo, {props.name}
      </Heading>
      {props.paragraphs.map((text) => (
        <Text key={text} style={paragraph}>
          {text}
        </Text>
      ))}
      {props.details.length > 0 ? (
        <Section
          style={{
            backgroundColor: EMAIL_COLORS.surface,
            borderRadius: "6px",
            padding: "12px 16px",
            margin: "0 0 20px",
          }}
        >
          {props.details.map((row) => (
            <Text
              key={row.label}
              style={{ fontSize: "15px", lineHeight: "22px", margin: "0 0 8px" }}
            >
              <span style={{ color: EMAIL_COLORS.muted, fontSize: "13px" }}>{row.label}</span>
              <br />
              <strong>{row.value}</strong>
            </Text>
          ))}
        </Section>
      ) : null}
      {props.closing.map((text) => (
        <Text key={text} style={{ ...paragraph, fontSize: "14px", color: EMAIL_COLORS.muted }}>
          {text}
        </Text>
      ))}
    </BrandLayout>
  );
}
