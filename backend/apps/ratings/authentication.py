from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken


class OptionalJWTAuthentication(JWTAuthentication):
    """For public read endpoints that show a bit more to a logged-in user: a stale or broken
    token is treated as no token instead of a 401 on a page anyone may open."""

    def authenticate(self, request):
        try:
            return super().authenticate(request)
        except InvalidToken:
            return None
