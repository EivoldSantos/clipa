import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Constants from 'expo-constants';
import ShareBubble from '../../modules/share-bubble';
import { store } from '../storage';
import { Palette, useTheme } from '../theme';

const NEEDS_NOTIFICATION_PERMISSION = Platform.OS === 'android' && Number(Platform.Version) >= 33;
// Store builds ship without the bubble (app.json extra.bubble = false); see plugins/with-play-store.js.
const BUBBLE_ENABLED = Constants.expoConfig?.extra?.bubble !== false;
const IS_XIAOMI = /xiaomi|redmi|poco/i.test(String((Platform.constants as { Manufacturer?: string } | undefined)?.Manufacturer ?? ''));

export default function Settings() {
  const { colors } = useTheme();
  const [autoDownload, setAutoDownload] = useState(store.getSetting('autoDownload') !== '0');
  const [quality, setQuality] = useState(store.getSetting('quality') === 'min' ? 'min' : 'max');

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.container}>
      <View style={[styles.row, { borderColor: colors.border, flexDirection: 'column', alignItems: 'stretch', gap: 4 }]}>
        <Text style={[styles.title, { color: colors.text }]}>Qualidade do vídeo</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>
          Máxima baixa a maior resolução disponível. Mínima gasta menos internet e espaço.
        </Text>
        <View style={[styles.segment, { borderColor: colors.border }]} accessibilityRole="radiogroup">
          {(['max', 'min'] as const).map((q) => {
            const selected = quality === q;
            return (
              <Pressable
                key={q}
                style={[styles.segmentItem, selected && { backgroundColor: colors.button }]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  setQuality(q);
                  store.setSetting('quality', q);
                }}
              >
                <Text style={{ color: selected ? colors.buttonText : colors.text, fontWeight: '600' }}>
                  {q === 'max' ? 'Máxima' : 'Mínima'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Row
        colors={colors}
        title="Baixar automaticamente ao abrir"
        subtitle="Se houver um link do TikTok ou do X copiado que ainda não foi baixado, o download começa sozinho."
        value={autoDownload}
        onChange={(v) => {
          setAutoDownload(v);
          store.setSetting('autoDownload', v ? '1' : '0');
        }}
      />
      {BUBBLE_ENABLED &&
        (ShareBubble ? (
          <BubbleSettings colors={colors} />
        ) : (
          <Text style={[styles.subtitle, { color: colors.muted }]}>A bolha flutuante só funciona no app Android instalado.</Text>
        ))}
    </ScrollView>
  );
}

function BubbleSettings({ colors }: { colors: Palette }) {
  const bubble = ShareBubble!;
  const [running, setRunning] = useState(bubble.isBubbleRunning());
  const [enabling, setEnabling] = useState(false);
  const [overlay, setOverlay] = useState(bubble.canDrawOverlays());
  const [notifications, setNotifications] = useState(!NEEDS_NOTIFICATION_PERMISSION);

  // Permissions are granted in system screens; re-read them whenever the user comes back.
  const refresh = useCallback(async () => {
    setOverlay(bubble.canDrawOverlays());
    setRunning(bubble.isBubbleRunning());
    if (NEEDS_NOTIFICATION_PERMISSION) {
      setNotifications(await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS));
    }
  }, [bubble]);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  // Start as soon as everything is granted after the user turned the switch on.
  useEffect(() => {
    if (enabling && overlay && notifications) {
      bubble.startBubble();
      setRunning(true);
      setEnabling(false);
    }
  }, [enabling, overlay, notifications, bubble]);

  const on = running || enabling;

  async function requestNotifications() {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) Linking.openSettings();
    refresh();
  }

  return (
    <>
      <Row
        colors={colors}
        title="Bolha flutuante"
        subtitle="Uma bolha fica sobre os outros apps. Copie um link do TikTok ou do X e toque nela para baixar."
        value={on}
        onChange={(v) => {
          if (v) {
            setEnabling(true);
          } else {
            bubble.stopBubble();
            setRunning(false);
            setEnabling(false);
          }
        }}
      />
      {on && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Permissões necessárias</Text>
          <Permission
            colors={colors}
            label="Sobrepor a outros apps"
            granted={overlay}
            action="Abrir ajuste"
            onPress={() => bubble.openOverlaySettings()}
          />
          {NEEDS_NOTIFICATION_PERMISSION && (
            <Permission
              colors={colors}
              label="Notificações (mantém a bolha ativa)"
              granted={notifications}
              action="Permitir"
              onPress={requestNotifications}
            />
          )}
          {IS_XIAOMI && (
            <View style={styles.permission}>
              <Text style={[styles.subtitle, { color: colors.muted, flex: 1 }]}>
                Xiaomi: ative também “Mostrar janelas pop-up em segundo plano” e “Início automático”, senão o sistema
                fecha a bolha.
              </Text>
              <SmallButton colors={colors} label="Abrir app" onPress={() => Linking.openSettings()} />
            </View>
          )}
          {running && <Text style={{ color: colors.ok }}>Bolha ativa. Arraste até o ✕ embaixo para fechar.</Text>}
        </View>
      )}
    </>
  );
}

function Row(props: { colors: Palette; title: string; subtitle: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = props;
  return (
    <View style={[styles.row, { borderColor: colors.border }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[styles.title, { color: colors.text }]}>{props.title}</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>{props.subtitle}</Text>
      </View>
      <Switch value={props.value} onValueChange={props.onChange} accessibilityLabel={props.title} />
    </View>
  );
}

function Permission(props: { colors: Palette; label: string; granted: boolean; action: string; onPress: () => void }) {
  const { colors } = props;
  return (
    <View style={styles.permission}>
      <Text style={{ color: props.granted ? colors.ok : colors.error, fontSize: 16 }}>{props.granted ? '✓' : '✕'}</Text>
      <Text style={{ color: colors.text, flex: 1 }}>{props.label}</Text>
      {!props.granted && <SmallButton colors={colors} label={props.action} onPress={props.onPress} />}
    </View>
  );
}

function SmallButton(props: { colors: Palette; label: string; onPress: () => void }) {
  return (
    <Pressable
      style={[styles.smallButton, { backgroundColor: props.colors.button }]}
      onPress={props.onPress}
      accessibilityRole="button"
    >
      <Text style={{ color: props.colors.buttonText, fontWeight: '600' }}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 16, fontWeight: '600' },
  subtitle: { fontSize: 13, lineHeight: 18 },
  card: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 14 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  permission: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  smallButton: { borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, padding: 3, marginTop: 8 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8 },
});
