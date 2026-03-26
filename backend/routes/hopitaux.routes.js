const express = require('express');
const router = express.Router();
const Hopital = require('../models/Hopital');
const { fetchHopitauxNearby } = require('../services/hopitaux.service');
const mongoose = require('mongoose');
const ObjectId = mongoose.Types.ObjectId;

// GET /hopitaux?lat=...&lng=... (récupération des hôpitaux proches)
router.get('/', async (req, res) => {
  const { lat, lng, radius } = req.query;
  if (!lat || !lng) return res.status(400).json({ error: "lat et lng requis" });

  try {
    // 1. Récupération via Overpass (toujours un tableau)
    let overpassHopitaux = [];
    try {
      overpassHopitaux = await fetchHopitauxNearby(lat, lng, radius);
    } catch (err) {
      console.error("Erreur Overpass :", err.message);
      return res.json([]); // en cas d'échec, renvoie un tableau vide
    }

    // 2. Vérification du type
    if (!Array.isArray(overpassHopitaux)) {
      console.warn("Overpass n'a pas retourné un tableau, renvoi de []");
      return res.json([]);
    }

    // 3. Fusion avec les données MongoDB
    const hopitauxComplets = await Promise.all(overpassHopitaux.map(async (hopital) => {
      const stock = await Hopital.findOne({ osmId: hopital.id });
      const adresseFinale = hopital.adresse && hopital.adresse.trim() !== ""
        ? hopital.adresse
        : stock?.adresse ?? "Adresse inconnue";

      return {
        ...hopital,
        adresse: adresseFinale,
        nombreAmbulances: stock?.nombreAmbulances ?? null,
        ambulances: stock?.ambulances ?? []
      };
    }));

    res.json(hopitauxComplets);
  } catch (err) {
    console.error("Erreur générale dans /hopitaux :", err);
    res.status(500).json([]);
  }
});

// GET /hopitaux/stocks – hôpitaux stockés en base
router.get('/stocks', async (req, res) => {
  try {
    const hopitaux = await Hopital.find();
    res.json(hopitaux);
  } catch (err) {
    res.status(500).json({ error: "Erreur MongoDB" });
  }
});

// POST /hopitaux/api/hopitaux – création d'un hôpital
router.post('/api/hopitaux', async (req, res) => {
  const { osmId, nom, adresse, position, nombreAmbulances, ambulances } = req.body;
  try {
    const hopital = new Hopital({ osmId, nom, adresse, position, nombreAmbulances, ambulances });
    await hopital.save();
    res.status(201).json(hopital);
  } catch (err) {
    res.status(500).json({ error: "Erreur enregistrement MongoDB" });
  }
});

// PUT /hopitaux/:id – mise à jour complète
router.put('/:id', async (req, res) => {
  try {
    const hopital = await Hopital.findById(req.params.id);
    if (!hopital) return res.status(404).json({ error: "Hôpital non trouvé" });

    hopital.nom = req.body.nom;
    hopital.adresse = req.body.adresse;
    hopital.region = req.body.region;
    hopital.position = req.body.position;
    hopital.osmId = req.body.osmId;
    hopital.profilVerifie = req.body.profilVerifie ?? hopital.profilVerifie;

    if (Array.isArray(req.body.ambulances)) {
      const existantes = hopital.ambulances || [];
      const fusion = req.body.ambulances.map(newAmb => {
        const deja = existantes.find(a => a.id === newAmb.id);
        return deja ? deja : newAmb;
      });
      hopital.ambulances = fusion;
    }

    hopital.contact = {
      telephoneUrgence: req.body.contact?.telephoneUrgence || "",
      telephoneSecondaire: req.body.contact?.telephoneSecondaire || "",
      email: req.body.contact?.email || "",
      siteWeb: req.body.contact?.siteWeb || ""
    };

    hopital.responsable = {
      nom: req.body.responsable?.nom || "",
      contact: req.body.responsable?.contact || ""
    };

    hopital.capacites = {
      lits: req.body.capacites?.lits || 0,
      sallesOperation: req.body.capacites?.sallesOperation || 0,
      ambulances: req.body.capacites?.ambulances || 0,
      urgenceDisponible: req.body.capacites?.urgenceDisponible || false,
      heuresOuverture: req.body.capacites?.heuresOuverture || ""
    };

    hopital.medias = {
      logo: req.body.medias?.logo || "",
      imageCouverture: req.body.medias?.imageCouverture || ""
    };

    await hopital.save();
    res.json({ message: "Hôpital mis à jour avec succès", hopital });
  } catch (err) {
    console.error("Erreur lors de la mise à jour de l'hôpital :", err);
    res.status(500).json({ error: "Erreur lors de la mise à jour de l'hôpital" });
  }
});

// PUT /hopitaux/profil/:id – mise à jour simplifiée du profil
router.put('/profil/:id', async (req, res) => {
  try {
    const hopital = await Hopital.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!hopital) return res.status(404).json({ message: 'Hôpital non trouvé' });
    res.json({ message: "Profil mis à jour avec succès", hopital });
  } catch (err) {
    console.error("Erreur update hopital:", err);
    res.status(500).json({ message: "Erreur serveur" });
  }
});

// GET /hopitaux/profil/:id – récupération du profil
router.get('/profil/:id', async (req, res) => {
  try {
    const hopital = await Hopital.findById(req.params.id);
    if (!hopital) return res.status(404).json({ message: "Hôpital non trouvé" });
    res.json(hopital);
  } catch (err) {
    console.error("Erreur lors de la récupération du profil:", err);
    res.status(500).json({ message: "Erreur serveur" });
  }
});

// GET /hopitaux/profil/by-email/:email – recherche par email
router.get('/profil/by-email/:email', async (req, res) => {
  try {
    const emailRecherche = req.params.email;
    const hopital = await Hopital.findOne({ "contact.email": { $regex: new RegExp(`^${emailRecherche}$`, 'i') } });
    if (!hopital) return res.status(404).json({ message: "Hôpital non trouvé pour cet email" });
    res.json(hopital);
  } catch (err) {
    console.error("Erreur lors de la récupération du profil par email:", err);
    res.status(500).json({ message: "Erreur serveur" });
  }
});

// DELETE /hopitaux/:id – suppression d'un hôpital
router.delete('/:id', async (req, res) => {
  console.log(" Suppression en cours pour ID :", req.params.id);
  try {
    const hopital = await Hopital.findByIdAndDelete(req.params.id);
    if (!hopital) return res.status(404).json({ error: "Hôpital non trouvé" });
    res.json({ message: " Hôpital supprimé avec succès", hopital });
  } catch (err) {
    console.error(" Erreur suppression hôpital:", err);
    res.status(500).json({ error: "Erreur lors de la suppression de l'hôpital" });
  }
});

// Route de test
router.put('/test-route/:id', async (req, res) => {
  console.log(' Route atteinte, ID:', req.params.id);
  return res.status(200).json({ test: "OK" });
});

module.exports = router;