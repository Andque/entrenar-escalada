import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.contracts.ExerciseRouteRequestContract

fun getIntent(client: HealthConnectClient, context: android.content.Context, id: String): android.content.Intent {
    return ExerciseRouteRequestContract(client).createIntent(context, id)
}
