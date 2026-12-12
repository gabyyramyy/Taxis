import React, { useEffect, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  SafeAreaView,
} from "react-native";

// Your laptop's local Wi-Fi IPv4 address
const API_BASE = "http://192.168.1.16:5000";
const ORG_SLUG = "st-mark";
const TEST_USER_ID = "user-member-uuid"; // Seeded MEMBER user ID

interface Group {
  id: string;
  name: string;
  description: string | null;
}

export default function MobileGroupsScreen() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [joiningGroupId, setJoiningGroupId] = useState<string | null>(null);
  const [joinedGroups, setJoinedGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetchGroups();
  }, []);

  async function fetchGroups() {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/api/orgs/${ORG_SLUG}/groups`);
      if (!res.ok) throw new Error("Failed to fetch groups");
      const data = await res.json();
      setGroups(data);
    } catch (err: any) {
      Alert.alert(
        "Connection Error",
        "Could not reach backend on your PC. Make sure your laptop and phone are on the same Wi-Fi!"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleJoin(groupId: string) {
    setJoiningGroupId(groupId);
    try {
      const res = await fetch(
        `${API_BASE}/api/orgs/${ORG_SLUG}/groups/${groupId}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: TEST_USER_ID }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        Alert.alert("Notice", data.error || "Could not join group");
        return;
      }

      setJoinedGroups((prev) => ({ ...prev, [groupId]: true }));
      Alert.alert("Success", "Join request submitted successfully (PENDING)!");
    } catch (err) {
      Alert.alert("Error", "Network request failed.");
    } finally {
      setJoiningGroupId(null);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.subtitle}>Taxis Mobile • {ORG_SLUG}</Text>
        <Text style={styles.title}>Ministries & Groups</Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>Loading groups from cloud...</Text>
        </View>
      ) : (
        <FlatList
          data={groups}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          renderItem={({ item }) => {
            const isPending = joinedGroups[item.id];
            const isSubmitting = joiningGroupId === item.id;

            return (
              <View style={styles.card}>
                <View>
                  <Text style={styles.groupName}>{item.name}</Text>
                  <Text style={styles.groupDesc}>
                    {item.description || "No description provided."}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.button, isPending && styles.buttonPending]}
                  onPress={() => handleJoin(item.id)}
                  disabled={isPending || isSubmitting}
                >
                  <Text style={styles.buttonText}>
                    {isSubmitting
                      ? "Submitting..."
                      : isPending
                      ? "⏳ Pending Approval"
                      : "Request to Join"}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#020617" },
  header: { padding: 20, borderBottomWidth: 1, borderBottomColor: "#1e293b" },
  subtitle: {
    color: "#818cf8",
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  title: { color: "#f8fafc", fontSize: 24, fontWeight: "bold", marginTop: 4 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { color: "#94a3b8", marginTop: 10, fontSize: 14 },
  listContainer: { padding: 20 },
  card: {
    backgroundColor: "#0f172a",
    borderWidth: 1,
    borderColor: "#1e293b",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    justifyContent: "space-between",
  },
  groupName: { color: "#ffffff", fontSize: 18, fontWeight: "600" },
  groupDesc: { color: "#94a3b8", fontSize: 14, marginTop: 6, marginBottom: 16 },
  button: {
    backgroundColor: "#4f46e5",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  buttonPending: {
    backgroundColor: "rgba(245, 158, 11, 0.15)",
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.4)",
  },
  buttonText: { color: "#ffffff", fontWeight: "600", fontSize: 14 },
});