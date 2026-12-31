// App entry. Background tasks must be defined before anything else loads,
// so Android can run them while Streaks is closed; then Expo Router starts.
import './src/backgroundTasks';
import 'expo-router/entry';
