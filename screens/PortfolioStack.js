import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import PortfolioList from './PortfolioList';
import StockDetail from './StockDetail';

const Stack = createStackNavigator();

export default function PortfolioStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen 
        name="Portföy" 
        component={PortfolioList} 
        options={{ title: 'Portföy' }} 
      />
      <Stack.Screen 
        name="Detay" 
        component={StockDetail} 
        options={{ title: 'Hisse Detay' }} 
      />
    </Stack.Navigator>
  );
}
