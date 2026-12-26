window.APP_CONFIG = {
  appName: "IITA Campus Guide",
  campusCenter: [7.4962, 3.9076], // IITA Ibadan approx. center
  defaultZoom: 15,
  colors: {
    green: "#0F4C2A",
    orange: "#F26522"
  },
  // Flip to true after adding your Firebase config below
  useFirebase: false,
  firebase: {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    databaseURL: "https://YOUR_PROJECT-default-rtdb.firebaseio.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT.appspot.com",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
  }
};