import SwiftUI

struct ContentView: View {
    var body: some View {
        VStack(spacing: 12) {
            Text("LeoneSIS")
                .font(.largeTitle)
                .fontWeight(.bold)
                .foregroundStyle(Color(red: 15/255, green: 118/255, blue: 110/255))

            Text("Every Student. Every School. One System.")
                .font(.body)
                .multilineTextAlignment(.center)

            Text("iOS (Swift) scaffold")
                .font(.headline)
                .padding(.top, 12)

            Text("API: \(APIConfig.baseURL)")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(red: 240/255, green: 253/255, blue: 250/255))
    }
}

#Preview {
    ContentView()
}
