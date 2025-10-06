import React from "react";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createStackNavigator } from "@react-navigation/stack";
import { StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

// Ekran importları
import HomeScreen from "./screens/HomeScreen";
import HisseScreen from "./screens/HisseScreen";
import PortfolioList from "./screens/PortfolioList";
// import StockDetail from "./screens/StockDetail"; // <-- KALDIRILDI
import ReportScreen from "./screens/ReportScreen";
import TarihScreen from "./screens/TarihScreen";
import SummaryScreen from "./screens/SummaryScreen";

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

// Portföy için Stack Navigator
function PortfolioStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="Portföy Listesi"
        component={PortfolioList}
        options={{ headerShown: false }}
      />
      {/* StockDetail Stack.Screen tanımı SİLİNDİ */}
    </Stack.Navigator>
  );
}

// Rapor için Stack Navigator (Değişiklik yapılmadı)
function ReportStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="Rapor Ekranı"
        component={ReportScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
}

// Uygulama Ana Navigasyon
export default function App() {
  return (
    <NavigationContainer theme={MyTheme}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: "rgb(13, 71, 161)",
          tabBarInactiveTintColor: "gray",
          tabBarLabelStyle: { fontWeight: "bold" },
          tabBarIcon: ({ focused, color, size }) => {
            let iconName;

            if (route.name === "Ana Sayfa") {
              iconName = focused ? "home" : "home-outline";
            } else if (route.name === "Özet") {
              iconName = focused ? "podium" : "podium-outline";
            } else if (route.name === "Hisse") {
              iconName = focused ? "stats-chart" : "stats-chart-outline";
            } else if (route.name === "Portföy") {
              iconName = focused ? "wallet" : "wallet-outline";
            } else if (route.name === "Geçmiş") {
              iconName = focused ? "time" : "time-outline";
            } else if (route.name === "Rapor") {
              iconName = focused ? "document-text" : "document-text-outline";
            }

            return <Ionicons name={iconName} size={size} color={color} />;
          },
        })}
      >
        <Tab.Screen name="Ana Sayfa" component={HomeScreen} />
        <Tab.Screen name="Özet" component={SummaryScreen} />
        <Tab.Screen name="Hisse" component={HisseScreen} />
        <Tab.Screen name="Portföy" component={PortfolioStack} />
        
        {/* 'Geçmiş' (TarihScreen) sekmesi ana menüde kalmaya devam ediyor */}
        <Tab.Screen name="Geçmiş" component={TarihScreen} />
        
        <Tab.Screen name="Rapor" component={ReportStack} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

// Tema
const MyTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: "#f3f6fb",
  },
};

// Stil
const styles = StyleSheet.create({
  // Uygulamanızın genel stilleri buraya eklenebilir.
});