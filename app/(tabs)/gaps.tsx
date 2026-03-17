import { View, Text, StyleSheet } from 'react-native';
import { Colors, Spacing, FontSize } from '../../constants/theme';

export default function GapsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Gap Analysis</Text>
      <Text style={styles.subtitle}>Coming soon</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.cream, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: FontSize.xxl, fontWeight: '700', color: Colors.forestGreen },
  subtitle: { fontSize: FontSize.md, color: Colors.muted, marginTop: Spacing.sm },
});
