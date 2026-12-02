import { Button, Section, Text } from "@react-email/components";
import { EmailHeading, EmailLayout } from "./_components/EmailLayout";
import { buttonPrimary, text, textMuted } from "./_components/theme";

/**
 * "Whoever drew you would like to know what you want." Sent when a giver taps
 * "Paprašyti norų" on the reveal. Never names the giver: that is the game.
 */
export function EventWishRequestEmail({
  eventName,
  eventUrl,
}: {
  eventName: string;
  eventUrl: string;
}) {
  return (
    <EmailLayout
      preview={`Tavo Kalėdų senelis renginyje „${eventName}“ laukia tavo norų`}
      footnote="Šį laišką gavai, nes dalyvauji renginyje Noriuto.lt. Kas tave ištraukė, lieka paslaptis."
    >
      <EmailHeading>Kalėdų senelis laukia tavo norų 🎁</EmailHeading>

      <Text style={text}>
        Tas, kuris tave ištraukė renginyje <strong>{eventName}</strong>, dar nežino,
        ko norėtum. Parašyk kelis žodžius arba pridėk norų, kad dovana tikrai pataikytų.
      </Text>

      <Section style={{ padding: "6px 0 4px" }}>
        <Button href={eventUrl} style={buttonPrimary}>
          Pridėti norų
        </Button>
      </Section>

      <Text style={{ ...textMuted, margin: "20px 0 0" }}>
        Užtenka ir trumpos žinutės, pvz., „knyga, šilta kepurė arba kava“.
      </Text>
    </EmailLayout>
  );
}
