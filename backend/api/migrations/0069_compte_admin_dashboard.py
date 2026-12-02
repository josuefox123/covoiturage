# Compte administrateur dédié au dashboard.
#
# En production, un compte « admin@zemy.bj » existait déjà avant la migration 0068 :
# elle n'y a pas touché (on ne modifie jamais un mot de passe existant), et son mot de
# passe n'est pas connu. Ce compte-ci a un identifiant distinct pour ne gêner personne.
# Seule l'empreinte du mot de passe provisoire est ici ; il doit être changé à la
# première connexion (doit_changer_mot_de_passe).

from django.db import migrations
from django.db.models import Q

ADMIN_EMAIL = 'dashboard@zemy.bj'
ADMIN_TELEPHONE = '+22900000099'
ADMIN_EMPREINTE = 'pbkdf2_sha256$1200000$du2zrw5899fZzhYPwgMMP3$2uG4/00ZYogH3R1UHAzOM8obvdhfm+COWuICL6gAJKg='


def creer_admin_dashboard(apps, schema_editor):
    User = apps.get_model('api', 'User')
    if User.objects.filter(Q(email__iexact=ADMIN_EMAIL) | Q(phone=ADMIN_TELEPHONE)).exists():
        return  # déjà créé : on ne touche jamais à un mot de passe existant
    User.objects.create(
        phone=ADMIN_TELEPHONE,
        email=ADMIN_EMAIL,
        full_name='Administration Zemy',
        password=ADMIN_EMPREINTE,
        is_staff=True,
        is_superuser=True,
        is_active=True,
        is_verified=True,
        doit_changer_mot_de_passe=True,
    )


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0068_compte_admin_initial'),
    ]

    operations = [
        migrations.RunPython(creer_admin_dashboard, migrations.RunPython.noop),
    ]
