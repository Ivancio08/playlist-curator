// Playlist Curator — Spicetify Custom App
// Analiza una playlist, marca canciones que no encajan con el resto,
// y permite añadir recomendaciones que sí pegan o quitar las que no.

const react = Spicetify.React;
const { useState, useEffect } = Spicetify.React;
const { CosmosAsync } = Spicetify;

// ---------- Utilidades de la API de Spotify (vía Cosmos, ya autenticada) ----------

async function getMyPlaylists() {
  const res = await CosmosAsync.get("https://api.spotify.com/v1/me/playlists?limit=50");
  return res.items;
}

async function getPlaylistTracks(playlistId) {
  let items = [];
  let url = `https://api.spotify.com/v1/playlists/${playlistId}/tracks?limit=100`;
  while (url) {
    const res = await CosmosAsync.get(url);
    items = items.concat(res.items.filter((it) => it.track && it.track.id));
    url = res.next;
  }
  return items;
}

async function getAudioFeatures(trackIds) {
  const chunks = [];
  for (let i = 0; i < trackIds.length; i += 100) {
    chunks.push(trackIds.slice(i, i + 100));
  }
  let features = [];
  for (const chunk of chunks) {
    const res = await CosmosAsync.get(
      `https://api.spotify.com/v1/audio-features?ids=${chunk.join(",")}`
    );
    features = features.concat(res.audio_features.filter(Boolean));
  }
  return features;
}

async function getRecommendations(seedTrackIds, targetFeatures) {
  const seeds = seedTrackIds.slice(0, 5).join(",");
  const params = new URLSearchParams({
    seed_tracks: seeds,
    limit: "15",
    target_energy: targetFeatures.energy.toFixed(2),
    target_danceability: targetFeatures.danceability.toFixed(2),
    target_valence: targetFeatures.valence.toFixed(2),
    target_tempo: Math.round(targetFeatures.tempo).toString(),
  });
  const res = await CosmosAsync.get(
    `https://api.spotify.com/v1/recommendations?${params.toString()}`
  );
  return res.tracks;
}

async function addTracksToPlaylist(playlistId, uris) {
  return CosmosAsync.post(`https://api.spotify.com/v1/playlists/${playlistId}/tracks`, { uris });
}

async function removeTracksFromPlaylist(playlistId, uris) {
  return CosmosAsync.del(`https://api.spotify.com/v1/playlists/${playlistId}/tracks`, {
    tracks: uris.map((uri) => ({ uri })),
  });
}

// ---------- Lógica de análisis ----------

const FEATURE_KEYS = ["danceability", "energy", "valence", "acousticness", "tempo"];

function average(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function distanceScore(track, profile) {
  let score = 0;
  score += Math.abs(track.danceability - profile.danceability);
  score += Math.abs(track.energy - profile.energy);
  score += Math.abs(track.valence - profile.valence);
  score += Math.abs(track.acousticness - profile.acousticness);
  score += Math.abs(track.tempo - profile.tempo) / 100;
  return score;
}

function analyzePlaylist(tracksWithFeatures) {
  const valid = tracksWithFeatures.filter((t) => t.features);
  const profile = {};
  FEATURE_KEYS.forEach((key) => {
    profile[key] = average(valid.map((t) => t.features[key]));
  });

  const scored = valid.map((t) => ({ ...t, distance: distanceScore(t.features, profile) }));
  scored.sort((a, b) => b.distance - a.distance);

  const distances = scored.map((t) => t.distance);
  const meanDist = average(distances);
  const variance = average(distances.map((d) => (d - meanDist) ** 2));
  const stdDev = Math.sqrt(variance);
  const threshold = meanDist + stdDev;

  return {
    profile,
    tracks: scored,
    outliers: scored.filter((t) => t.distance > threshold),
  };
}

function buttonStyle(color) {
  return {
    background: color,
    border: "none",
    borderRadius: "6px",
    color: "white",
    padding: "10px 16px",
    margin: "8px 8px 8px 0",
    cursor: "pointer",
  };
}

// ---------- Componente principal ----------

function PlaylistCuratorApp() {
  const [playlists, setPlaylists] = useState([]);
  const [selected, setSelected] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    getMyPlaylists().then(setPlaylists).catch((e) => setStatus("Error cargando playlists: " + e.message));
  }, []);

  async function loadPlaylist(playlist) {
    setSelected(playlist);
    setAnalysis(null);
    setRecommendations([]);
    setStatus("Leyendo canciones...");

    try {
      const items = await getPlaylistTracks(playlist.id);
      const ids = items.map((it) => it.track.id);

      setStatus("Analizando audio features...");
      const features = await getAudioFeatures(ids);
      const featureMap = Object.fromEntries(features.map((f) => [f.id, f]));

      const enriched = items.map((it) => ({
        id: it.track.id,
        uri: it.track.uri,
        name: it.track.name,
        artists: it.track.artists.map((a) => a.name).join(", "),
        features: featureMap[it.track.id],
      }));

      const result = analyzePlaylist(enriched);
      setAnalysis(result);

      setStatus("Buscando recomendaciones...");
      const seedIds = result.tracks
        .filter((t) => !result.outliers.includes(t))
        .slice(0, 5)
        .map((t) => t.id);
      const recs = await getRecommendations(seedIds, result.profile);
      setRecommendations(recs);
      setStatus("");
    } catch (e) {
      setStatus("Error: " + e.message);
    }
  }

  async function handleRemoveOutliers() {
    if (!analysis || analysis.outliers.length === 0) return;
    setStatus("Quitando canciones que no encajan...");
    await removeTracksFromPlaylist(selected.id, analysis.outliers.map((t) => t.uri));
    Spicetify.showNotification(`${analysis.outliers.length} canciones eliminadas`);
    loadPlaylist(selected);
  }

  async function handleAddRecommendations() {
    if (recommendations.length === 0) return;
    setStatus("Añadiendo canciones recomendadas...");
    const uris = recommendations.map((t) => t.uri);
    await addTracksToPlaylist(selected.id, uris);
    Spicetify.showNotification(`${uris.length} canciones añadidas`);
    loadPlaylist(selected);
  }

  return react.createElement(
    "div",
    { className: "contentSpacing", style: { padding: "20px" } },
    react.createElement("h1", null, "🎧 Playlist Curator"),

    react.createElement(
      "select",
      {
        onChange: (e) => {
          const pl = playlists.find((p) => p.id === e.target.value);
          if (pl) loadPlaylist(pl);
        },
        defaultValue: "",
        style: { padding: "8px", marginBottom: "16px", minWidth: "300px" },
      },
      react.createElement("option", { value: "", disabled: true }, "Elige una playlist..."),
      playlists.map((p) =>
        react.createElement("option", { key: p.id, value: p.id }, `${p.name} (${p.tracks.total})`)
      )
    ),

    status && react.createElement("p", null, status),

    analysis &&
      react.createElement(
        "div",
        null,
        react.createElement("h2", null, `Análisis de "${selected.name}"`),
        react.createElement(
          "p",
          null,
          `Perfil medio — Danceability: ${analysis.profile.danceability.toFixed(2)}, ` +
            `Energy: ${analysis.profile.energy.toFixed(2)}, ` +
            `Valence: ${analysis.profile.valence.toFixed(2)}, ` +
            `Tempo: ${Math.round(analysis.profile.tempo)} BPM`
        ),

        react.createElement("h3", null, `❌ No encajan (${analysis.outliers.length})`),
        react.createElement(
          "ul",
          null,
          analysis.outliers.map((t) =>
            react.createElement("li", { key: t.id }, `${t.name} — ${t.artists}`)
          )
        ),
        analysis.outliers.length > 0 &&
          react.createElement(
            "button",
            { onClick: handleRemoveOutliers, style: buttonStyle("#e74c3c") },
            "Quitar estas canciones"
          ),

        react.createElement("h3", null, `✅ Recomendadas para añadir (${recommendations.length})`),
        react.createElement(
          "ul",
          null,
          recommendations.map((t) =>
            react.createElement(
              "li",
              { key: t.id },
              `${t.name} — ${t.artists.map((a) => a.name).join(", ")}`
            )
          )
        ),
        recommendations.length > 0 &&
          react.createElement(
            "button",
            { onClick: handleAddRecommendations, style: buttonStyle("#2ecc71") },
            "Añadir estas canciones"
          )
      )
  );
}

// Spicetify llama a esta función para montar la app — NO hay que llamar a ReactDOM.render manualmente
function render() {
  return react.createElement(PlaylistCuratorApp);
}
