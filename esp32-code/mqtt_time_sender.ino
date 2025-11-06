#include <WiFi.h>
#include <PubSubClient.h>
#include <time.h>
#include <ESP32Servo.h>

// WiFi credentials - CHANGE THESE
const char* ssid = "The Garage 2.4G";
const char* password = "63219623082168309";

// MQTT Broker settings
const char* mqtt_server = "broker.hivemq.com";
const int mqtt_port = 1883;

// MQTT Topics
const char* topic_time = "esp32/time";
const char* topic_interval = "esp32/interval";
const char* topic_servo = "esp32/servo";           // NEW: Servo control topic
const char* topic_servo_feedback = "esp32/servo/feedback";  // NEW: Servo feedback

// Servo settings
#define SERVO_PIN 18
Servo myServo;
int currentAngle = 90;  // Start at center position

// NTP Server for time
const char* ntpServer = "pool.ntp.org";
const long gmtOffset_sec = 0;
const int daylightOffset_sec = 0;

WiFiClient espClient;
PubSubClient client(espClient);

unsigned long lastMsg = 0;
int interval = 5000;  // Default 5 seconds

void setup() {
  Serial.begin(115200);
  
  Serial.println("\n\n=================================");
  Serial.println("ESP32 MQTT Servo Controller");
  Serial.println("=================================\n");
  
  // Initialize Servo
  myServo.attach(SERVO_PIN);
  myServo.write(currentAngle);
  Serial.print("🎛️  Servo initialized at angle: ");
  Serial.println(currentAngle);
  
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
      interval = newInterval * 1000;
      Serial.print("⏱️  Interval changed to: ");
      Serial.print(newInterval);
      Serial.println(" seconds");
    }
  }
  
  // NEW: Handle servo control message
  if (String(topic) == topic_servo) {
    int angle = message.toInt();
    if (angle >= 0 && angle <= 180) {
      currentAngle = angle;
      myServo.write(currentAngle);
      Serial.print("🎛️  Servo moved to angle: ");
      Serial.print(currentAngle);
      Serial.println("°");
      
      // Send feedback
      String feedback = String(currentAngle);
      client.publish(topic_servo_feedback, feedback.c_str());
    } else {
      Serial.println("❌ Invalid angle! Must be 0-180");
    }
  }
}

void reconnect() {
  while (!client.connected()) {
    Serial.print("Connecting to MQTT broker...");
    
    String clientId = "ESP32Client-";
    clientId += String(random(0xffff), HEX);
    
    if (client.connect(clientId.c_str())) {
      Serial.println(" ✅ Connected!");
      
      // Subscribe to topics
      client.subscribe(topic_interval);
      client.subscribe(topic_servo);  // NEW: Subscribe to servo topic
      Serial.print("📡 Subscribed to: ");
      Serial.print(topic_interval);
      Serial.print(" & ");
      Serial.println(topic_servo);
      
      // Send initial servo position
      String feedback = String(currentAngle);
      client.publish(topic_servo_feedback, feedback.c_str());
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
    
    if (client.publish(topic_time, currentTime.c_str())) {
      Serial.println("✅ Published successfully");
    } else {
      Serial.println("❌ Publish failed");
    }
    
    Serial.print("Next update in ");
    Serial.print(interval / 1000);
    Serial.println(" seconds");
    Serial.print("Current servo angle: ");
    Serial.print(currentAngle);
    Serial.println("°\n");
  }
}