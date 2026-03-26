const express = require('express');
const router = express.Router();
const Appel = require('../models/Appel'); // Assurez-vous que le modèle existe

router.post('/emergency', async (req, res) => {
  try {
    const { esoSummary, sessionId } = req.body;

    console.log(`📩 Reçu un appel du chatbot (session ${sessionId}) :`, esoSummary);

    if (!esoSummary || !sessionId) {
      return res.status(400).json({ error: 'Données incomplètes' });
    }

    // Création de l'appel avec tous les champs nécessaires
    const nouvelAppel = new Appel({
      description: `${esoSummary.symptom || ''} - ${esoSummary.bodyPart || ''}`,
      patientName: `Patient (chatbot)`, // nom générique
      localisation: esoSummary.patientLocation || 'Adresse non précisée',
      heureAppel: new Date(),
      gravite: esoSummary.severity || 'faible',
      notifie: false,
      ambulanceAffectee: null,
      etat: 'en attente',
      position: { lat: 0, lng: 0 }, // valeur par défaut (le frontend peut gérer null)
      createdAt: new Date(),
      updatedAt: new Date(),
      interventions: []
    });

    await nouvelAppel.save();

    console.log(`✅ Appel créé avec succès (ID: ${nouvelAppel._id})`);

    res.status(201).json({
      message: 'Appel créé avec succès',
      callId: nouvelAppel._id
    });
  } catch (error) {
    console.error('❌ Erreur lors de la création de l’appel depuis le chatbot:', error);
    res.status(500).json({ error: 'Erreur interne du serveur' });
  }
});

module.exports = router;