import { ScrollView, Text, View } from 'react-native';
import { C } from '../../theme';

export default function LearnScreen() {
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <View style={{ backgroundColor: C.card, borderRadius: 12, padding: 16 }}>
        <Text style={{ color: C.text, fontSize: 18, fontWeight: '800' }}>Обучение</Text>
        <Text style={{ color: C.text2, marginTop: 6 }}>Курс и задачи появятся в следующей сборке.</Text>
      </View>
    </ScrollView>
  );
}
