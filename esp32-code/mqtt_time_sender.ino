#include <WiFi.h>
#include <PubSubClient.h>
#include <time.h>

// WiFi credentials - CHANGE THESE
const char* ssid = "The Garage 5G";
const char* password = "63219623082168309";

// MQTT Broker settings
const char* mqtt_server = "broker.hivemq.com";
const int mqtt_port = 1883;

// MQTT Topics
const char* topic_time = "esp32/time";
const char* topic_interval = "esp32/interval";

// NTP Server for time
const char* ntpServer = "pool.ntp.org";
const long gmtOffset_sec = 0;          // Change for your timezone (e.g., 3600 for GMT+1)
const int daylightOffset_sec = 0;

WiFiClient espClient;
PubSubClient client(espClient);

unsigned long lastMsg = 0;
int interval = 5000;  // Default 5 seconds

void setup() {
  Serial.begin(115200);
  
  Serial.println("\n\n=================================");
  Serial.println("ESP32 MQTT Time Sender");
  Serial.println("=================================\n");
  
  // Connect to WiFi
  setup_wifi();
  
  // Configure time
  configTime(gmtOffset_sec, daylightOffset_sec, ntpServer);
  Serial.println("Waiting for time sync...");
  delay(2000);
  
  // Set MQTT server
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);
  
  Serial.println("Setup complete!\n");
}

void setup_wifi() {
  delay(10);
  Serial.print("Connecting to WiFi: ");
  Serial.println(ssid);
  
  WiFi.begin(ssid, password);
  
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ WiFi connected!");
    Serial.print("IP address: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\n❌ WiFi connection failed!");
  }
}

void callback(char* topic, byte* payload, unsigned int length) {
  Serial.print("📩 Message arrived [");
  Serial.print(topic);
  Serial.print("]: ");
  
  String message = "";
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  Serial.println(message);
  
  // Check if it's interval change message
  if (String(topic) == topic_interval) {
    int newInterval = message.toInt();
    if (newInterval > 0 && newInterval <= 300) {
      interval = newInterval * 1000;  // Convert to milliseconds
      Serial.print("⏱️  Interval changed to: ");
      Serial.print(newInterval);
      Serial.println(" seconds");
    }
  }
}

void reconnect() {
  while (!client.connected()) {
    Serial.print("Connecting to MQTT broker...");
    
    // Create unique client ID
    String clientId = "ESP32Client-";
    clientId += String(random(0xffff), HEX);
    
    if (client.connect(clientId.c_str())) {
      Serial.println(" ✅ Connected!");
      
      // Subscribe to interval topic
      client.subscribe(topic_interval);
      Serial.print("📡 Subscribed to: ");
      Serial.println(topic_interval);
    } else {
      Serial.print(" ❌ Failed, rc=");
      Serial.print(client.state());
      Serial.println(" Retrying in 5 seconds...");
      delay(5000);
    }
  }
}

String getFormattedTime() {
  struct tm timeinfo;
  if (!getLocalTime(&timeinfo)) {
    Serial.println("Failed to obtain time");
    return "Time unavailable";
  }
  
  char timeString[50];
  strftime(timeString, sizeof(timeString), "%Y-%m-%d %H:%M:%S", &timeinfo);
  return String(timeString);
}

void loop() {
  // Reconnect if connection lost
  if (!client.connected()) {
    reconnect();
  }
  client.loop();
  
  unsigned long now = millis();
  
  // Send time at specified interval
  if (now - lastMsg > interval) {
    lastMsg = now;
    
    String currentTime = getFormattedTime();
    
    Serial.print("📤 Sending time: ");
    Serial.println(currentTime);
    
    // Publish to MQTT
    if (client.publish(topic_time, currentTime.c_str())) {
      Serial.println("✅ Published successfully");
    } else {
      Serial.println("❌ Publish failed");
    }
    
    Serial.print("Next update in ");
    Serial.print(interval / 1000);
    Serial.println(" seconds\n");
  }
}