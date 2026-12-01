import { Image, StyleSheet, View } from 'react-native';
import { colors, Text } from './ProductUi';

export function ServiceBrand() {
  return <View style={styles.brand}>
    <Image source={require('../../../assets/service-symbol-transparent.png')} accessibilityLabel="수리수리마수리 로고" resizeMode="contain" style={styles.symbol} />
    <Text style={styles.name}>수리수리마수리</Text>
  </View>;
}

const styles=StyleSheet.create({
  brand:{flexDirection:'row',alignItems:'center',gap:9,marginBottom:18},
  symbol:{width:34,height:34},
  name:{fontSize:18,fontWeight:'800',color:colors.brandNavy},
});
