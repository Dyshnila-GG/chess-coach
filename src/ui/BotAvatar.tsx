import { View } from 'react-native';
import { PieceImg } from './Board';

export function BotAvatar({ piece, color, size = 48 }: { piece: string; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 8, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <PieceImg code={piece} size={size * 0.85} />
    </View>
  );
}
