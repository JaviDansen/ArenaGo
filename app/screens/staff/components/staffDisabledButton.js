import { StyleSheet } from 'react-native';
import { liveColors } from '../../admin/components/AdminLiveUI';

export const staffDisabledButton = StyleSheet.create({
  box: { backgroundColor: liveColors.iconFill, borderColor: liveColors.muted, borderWidth: 1, opacity: 1 },
  text: { color: liveColors.muted },
});
