import { Text, View } from 'react-native';
import { C } from '../../theme';

export default function LessonScreen() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: C.text2 }}>Урок появится в следующей сборке.</Text>
    </View>
  );
}
