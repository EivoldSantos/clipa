import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../Icon';
import { useTheme } from '../theme';
import { useDownloader } from '../useDownloader';

export default function Home() {
  const { setPref, scheme, colors } = useTheme();
  const { url, setUrl, busy, status, error, download } = useDownloader();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { top: insets.top + 12 }]}>
        <Pressable
          style={[styles.roundButton, { borderColor: colors.border }]}
          onPress={() => router.push('/settings')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Configurações"
        >
          <Icon name="settings" size={22} color={colors.text} />
        </Pressable>
        {/* Inverse colors: white sun button on dark theme, dark moon button on light theme. */}
        <Pressable
          style={[styles.roundButton, { backgroundColor: colors.text, borderColor: colors.text }]}
          onPress={() => setPref(scheme === 'dark' ? 'light' : 'dark')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={scheme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
        >
          <Icon name={scheme === 'dark' ? 'sun' : 'moon'} size={22} color={colors.bg} />
        </Pressable>
      </View>

      <Text style={[styles.title, { color: colors.text }]}>Salvar vídeo</Text>
      <TextInput
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
        placeholderTextColor={colors.placeholder}
        keyboardAppearance={scheme}
        value={url}
        onChangeText={setUrl}
        placeholder="Cole o link do TikTok"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        editable={!busy}
        accessibilityLabel="Link do TikTok"
      />
      <Pressable
        style={[styles.button, { backgroundColor: colors.button }, (busy || !url.trim()) && styles.disabled]}
        onPress={() => download(url)}
        disabled={busy || !url.trim()}
        accessibilityRole="button"
      >
        {busy ? (
          <ActivityIndicator color={colors.buttonText} />
        ) : (
          <Text style={[styles.buttonText, { color: colors.buttonText }]}>Baixar</Text>
        )}
      </Pressable>
      {!!status && <Text style={{ color: colors.text }}>{status}</Text>}
      {!!error && <Text style={{ color: colors.error }}>{error}</Text>}
      <Text style={[styles.note, { color: colors.muted }]}>
        Salve apenas vídeos públicos que você tem direito de guardar. Dê crédito ao criador.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  topBar: { position: 'absolute', right: 20, flexDirection: 'row', gap: 12 },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 28, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 10, padding: 14, fontSize: 16 },
  button: { borderRadius: 10, padding: 16, alignItems: 'center' },
  disabled: { opacity: 0.4 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  note: { fontSize: 12, marginTop: 24 },
});
