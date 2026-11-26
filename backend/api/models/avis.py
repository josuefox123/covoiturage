"""
Zemy — Modeles Avis : UserRating
"""
import uuid

from django.db import models

from .utilisateur import User
from .trajet import Ride


class UserRating(models.Model):
    """
    Note laissée par un utilisateur à un autre après un trajet effectué ensemble
    (conducteur ↔ passager).

    Contraintes :
        - une seule note par (auteur, personne notée, trajet) : empêche de noter en boucle ;
        - l'auteur et la personne notée sont différents (vérifié par la vue).
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    rater = models.ForeignKey(User, on_delete=models.CASCADE, related_name='ratings_given')
    rated = models.ForeignKey(User, on_delete=models.CASCADE, related_name='ratings_received')
    ride = models.ForeignKey(Ride, on_delete=models.CASCADE, related_name='user_ratings')
    score = models.FloatField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Note utilisateur"
        verbose_name_plural = "Notes utilisateurs"
        constraints = [
            models.UniqueConstraint(fields=['rater', 'rated', 'ride'], name='unique_user_rating_per_ride'),
        ]

    def __str__(self):
        return f"{self.rater_id} → {self.rated_id} : {self.score}/5"
