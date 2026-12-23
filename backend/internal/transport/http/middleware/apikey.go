package middleware

import (
	"errors"

	apikeyService "dexter-full/internal/application/apikey"
	"dexter-full/internal/constants"
	"dexter-full/internal/domain/apikey"
	"dexter-full/internal/domain/user"
	"dexter-full/pkg/http/response"

	"github.com/gin-gonic/gin"
)

// headerAPISecret carries the secret of the API key named by headerAPIKey.
const headerAPISecret = "X-Api-Secret"

// ApiKeyAuth is the API key + secret authentication middleware.
// It reads credentials from the X-Api-Key / X-Api-Secret headers, verifies them
// against the database, and injects the user into the context.
//
// Like Auth, it answers 401 only for what is wrong with the credentials. Any
// other failure (the database is unreachable) goes to ErrorHandler as a 500,
// so an outage does not tell every client that its key stopped working.
func ApiKeyAuth(akService apikeyService.Service, userRepo user.Repository) gin.HandlerFunc {
	return func(c *gin.Context) {
		key := c.GetHeader(headerAPIKey)
		secret := c.GetHeader(headerAPISecret)

		if key == "" || secret == "" {
			response.Unauthorized(c, "missing X-Api-Key or X-Api-Secret")
			c.Abort()
			return
		}

		// 1. Verify key + secret and obtain the userID
		userID, err := akService.Authenticate(c.Request.Context(), key, secret)
		if err != nil {
			if errors.Is(err, apikey.ErrInvalidCredentials) {
				response.Unauthorized(c, "invalid api credentials")
			} else {
				_ = c.Error(err)
			}
			c.Abort()
			return
		}

		// 2. Load the user record
		userEntity, err := userRepo.GetByID(c.Request.Context(), userID)
		if err != nil {
			if errors.Is(err, user.ErrNotFound) {
				response.Unauthorized(c, "user not found")
			} else {
				_ = c.Error(err)
			}
			c.Abort()
			return
		}

		if !userEntity.IsActive {
			response.Unauthorized(c, "user is inactive")
			c.Abort()
			return
		}

		// 3. Inject into the context (consistent with the JWT middleware)
		c.Set(constants.ContextKeyUserID, userEntity.ID)
		c.Set(constants.ContextKeyWalletAddress, userEntity.WalletAddress)

		c.Next()
	}
}
